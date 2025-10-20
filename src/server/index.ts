import express from 'express';
import { 
  InitResponse, IncrementResponse, DecrementResponse, 
  PlayerInput, GameStateResponse
} from '../shared/types/api';
import { redis, createServer, context } from '@devvit/web/server';
import { createPost } from './core/post';

const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.text());

const router = express.Router();

// Generate a simple session ID for each client
const generateSessionId = () => {
  return Math.random().toString(36).substring(2, 15);
};

// FIXED: Better input aggregation that tracks unique players, not individual inputs
const aggregateInputs = async (postId: string) => {
  const inputsJson = await redis.get(`inputs:${postId}`);
  if (!inputsJson) {
    return { left: false, right: false, jump: false, playerCount: 0 };
  }
  
  const allInputs: (PlayerInput & { sessionId: string })[] = JSON.parse(inputsJson);
  const now = Date.now();
  
  // Only consider inputs from last 1500ms
  const freshInputs = allInputs.filter(
    input => (now - input.timestamp) < 1500
  );
  
  if (freshInputs.length === 0) {
    return { left: false, right: false, jump: false, playerCount: 0 };
  }
  
  // Get unique players (by sessionId) and their most recent inputs
  const uniquePlayers = new Map<string, PlayerInput & { sessionId: string }>();
  
  freshInputs.forEach((input) => {
    const existing = uniquePlayers.get(input.sessionId);
    if (!existing || input.timestamp > existing.timestamp) {
      uniquePlayers.set(input.sessionId, input);
    }
  });
  
  // Count votes from the most recent input of each unique player
  let leftCount = 0;
  let rightCount = 0;
  let jumpCount = 0;
  
  uniquePlayers.forEach((input) => {
    if (input.left) leftCount++;
    if (input.right) rightCount++;
    if (input.jump) jumpCount++;
  });
  
  const playerCount = uniquePlayers.size; // Count unique players, not inputs
  
  return {
    left: leftCount > rightCount,
    right: rightCount > leftCount,
    jump: jumpCount > 0,
    playerCount,
  };
};

// API: Submit player input
router.post('/api/submit-input', async (req, res) => {
  const { postId } = context;
  if (!postId) {
    res.status(400).json({ error: 'postId required' });
    return;
  }

  try {
    const { left, right, jump, sessionId } = req.body;
    
    // Generate sessionId if not provided
    const finalSessionId = sessionId || generateSessionId();
    
    const input: PlayerInput & { sessionId: string } = {
      left: !!left,
      right: !!right,
      jump: !!jump,
      timestamp: Date.now(),
      sessionId: finalSessionId,
    };
    
    // Get current inputs
    const inputsJson = await redis.get(`inputs:${postId}`);
    const inputs: (PlayerInput & { sessionId: string })[] = inputsJson ? JSON.parse(inputsJson) : [];
    
    // Add new input
    inputs.push(input);
    
    // DON'T remove inputs - just store them
    await redis.set(`inputs:${postId}`, JSON.stringify(inputs));
    
    res.json({ success: true, sessionId: finalSessionId });
  } catch (error) {
    console.error('Error submitting input:', error);
    res.status(400).json({ error: 'Failed to submit input' });
  }
});

// API: Get community input
router.get('/api/community-input', async (req, res) => {
  const { postId } = context;
  if (!postId) {
    res.status(400).json({ error: 'postId required' });
    return;
  }

  try {
    const result = await aggregateInputs(postId);
    res.json(result);
  } catch (error) {
    console.error('Error getting community input:', error);
    res.status(400).json({ error: 'Failed to get community input' });
  }
});

// FIXED: Return proper GameStateResponse format that client expects
router.get('/api/game-state', async (req, res) => {
  const { postId } = context;
  if (!postId) {
    res.status(400).json({ error: 'postId required' });
    return;
  }

  try {
    const communityInput = await aggregateInputs(postId);
    
    // Return in the EXACT format the client expects
    const response: GameStateResponse = {
      type: 'gamestate',
      state: {
        playerX: 0, // Dummy values - client handles all physics
        playerY: 0,
        velocityX: 0,
        velocityY: 0,
        isGrounded: true,
        isJumping: false,
        mountainHeight: 600,
        gameComplete: false,
      },
      aggregatedInput: {
        horizontalDirection: communityInput.left ? -1 : (communityInput.right ? 1 : 0),
        jumpRequested: communityInput.jump,
        playerCount: communityInput.playerCount,
        averageInputAge: 0,
      },
      debugInfo: {
        inputsReceived: communityInput.playerCount,
        lastUpdate: Date.now(),
      },
    };
    
    res.json(response);
  } catch (error) {
    console.error('Error getting game state:', error);
    res.status(400).json({ error: 'Failed to get game state' });
  }
});

// Existing endpoints for counter demo
router.get('/api/init', async (_req, res) => {
  const { postId } = context;
  if (!postId) {
    res.status(400).json({ error: 'postId required' });
    return;
  }

  try {
    const count = await redis.get('count');
    res.json({
      type: 'init',
      postId: postId,
      count: count ? parseInt(count) : 0,
    });
  } catch (error) {
    console.error('API Init Error:', error);
    res.status(400).json({ error: 'Initialization failed' });
  }
});

router.post('/api/increment', async (_req, res) => {
  const { postId } = context;
  if (!postId) {
    res.status(400).json({ error: 'postId required' });
    return;
  }

  res.json({
    count: await redis.incrBy('count', 1),
    postId,
    type: 'increment',
  });
});

router.post('/api/decrement', async (_req, res) => {
  const { postId } = context;
  if (!postId) {
    res.status(400).json({ error: 'postId required' });
    return;
  }

  res.json({
    count: await redis.incrBy('count', -1),
    postId,
    type: 'decrement',
  });
});

// Devvit internal endpoints
router.post('/internal/on-app-install', async (_req, res) => {
  try {
    const post = await createPost();
    res.json({
      status: 'success',
      message: `Post created in subreddit ${context.subredditName} with id ${post.id}`,
    });
  } catch (error) {
    console.error('Error creating post:', error);
    res.status(400).json({ error: 'Failed to create post' });
  }
});

router.post('/internal/menu/post-create', async (_req, res) => {
  try {
    const post = await createPost();
    res.json({
      navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${post.id}`,
    });
  } catch (error) {
    console.error('Error creating post:', error);
    res.status(400).json({ error: 'Failed to create post' });
  }
});

app.use(router);

const port = process.env.WEBBIT_PORT || 3000;
const server = createServer(app);
server.on('error', (err) => console.error(`server error; ${err.stack}`));
server.listen(port, () => console.log(`http://localhost:${port}`));
