import { Scene } from 'phaser';
import * as Phaser from 'phaser';
import { PlayerInput } from '../../../shared/types/api';

export class CommunityClimb extends Scene {
  // Game objects
  camera: Phaser.Cameras.Scene2D.Camera;
  player: Phaser.Physics.Arcade.Sprite;
  mountainGraphics: Phaser.GameObjects.Graphics;
  platforms: Phaser.Physics.Arcade.StaticGroup;

  // UI elements
  inputDisplay: Phaser.GameObjects.Text;
  playerCountDisplay: Phaser.GameObjects.Text;
  debugDisplay: Phaser.GameObjects.Text;
  statusDisplay: Phaser.GameObjects.Text;
  winText: Phaser.GameObjects.Text | null = null;

  // Input tracking
  keys: Phaser.Types.Input.Keyboard.CursorKeys;
  
  // Community input from server
  communityInput = { left: false, right: false, jump: false, playerCount: 0 };
  
  // Game state
  gameComplete = false;
  lastServerUpdate = 0;
  serverConnected = false;
  connectionAttempts = 0;
  maxConnectionAttempts = 10;
  
  // Game loop timers
  inputTimer: Phaser.Time.TimerEvent | null = null;
  stateTimer: Phaser.Time.TimerEvent | null = null;
  debugTimer: Phaser.Time.TimerEvent | null = null;
  
  // Debug info
  debugInfo = {
    fps: 0,
    ping: 0,
    playersConnected: 0,
    inputsThisSecond: 0,
  };

  constructor() {
    super('CommunityClimb');
  }

  create() {
    console.log('CommunityClimb scene created');
    
    this.camera = this.cameras.main;
    this.camera.setBackgroundColor(0x87ceeb);

    this.createMountainTilemap();
    this.createPlayer();
    this.createUI();
    this.setupInput();
    this.setupPhysics();
    this.testServerConnection();

    console.log('CommunityClimb setup complete');
  }

  private async testServerConnection() {
    console.log('Testing server connection...');
    this.updateStatus('Connecting to server...');
    
    try {
      const response = await fetch('/api/community-input');
      
      if (response.ok) {
        console.log('Server connection successful');
        this.serverConnected = true;
        this.updateStatus('Connected! Starting game...');
        
        this.time.delayedCall(500, () => {
          this.startGameLoop();
          this.updateStatus('Game active - Use arrow keys!');
        });
      } else {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
    } catch (error) {
      console.error('Server connection failed:', error);
      this.connectionAttempts++;
      
      if (this.connectionAttempts < this.maxConnectionAttempts) {
        this.updateStatus(`Connection failed, retrying... (${this.connectionAttempts}/${this.maxConnectionAttempts})`);
        
        this.time.delayedCall(2000, () => {
          this.testServerConnection();
        });
      } else {
        this.updateStatus('Server connection failed. Playing offline mode.');
        this.serverConnected = false;
        console.log('Running in offline mode with local physics only');
      }
    }
  }

  private updateStatus(message: string) {
    if (this.statusDisplay) {
      this.statusDisplay.setText(`Status: ${message}`);
    }
  }

  private createMountainTilemap() {
    console.log('Creating mountain with Phaser collision');
    
    // Create platforms group for collision
    this.platforms = this.physics.add.staticGroup();
    
    // Create visual mountain
    this.mountainGraphics = this.add.graphics();
    this.mountainGraphics.fillStyle(0x8b7355, 1);
    
    const mountainPoints = [
      0, 600, 150, 500, 300, 300, 400, 200, 500, 300, 650, 500, 800, 600, 800, 700, 0, 700
    ];
    
    this.mountainGraphics.beginPath();
    this.mountainGraphics.moveTo(mountainPoints[0], mountainPoints[1]);
    for (let i = 2; i < mountainPoints.length; i += 2) {
      this.mountainGraphics.lineTo(mountainPoints[i], mountainPoints[i + 1]);
    }
    this.mountainGraphics.closePath();
    this.mountainGraphics.fillPath();
    
    // Add snow cap at summit
    this.mountainGraphics.fillStyle(0xffffff, 1);
    this.mountainGraphics.fillTriangle(350, 200, 450, 200, 400, 150);
    
    // Add flag at summit for visual goal
    this.mountainGraphics.fillStyle(0xff0000, 1);
    this.mountainGraphics.fillRect(398, 140, 4, 20);
    this.mountainGraphics.fillTriangle(402, 140, 402, 150, 415, 145);

    // Create collision platforms that match the mountain shape
    this.createMountainCollision();
  }

  private createMountainCollision() {
    // Create invisible collision rectangles that follow mountain contour
    const segments = [
      { x: 75, y: 550, width: 150, height: 20 },    // Left slope
      { x: 225, y: 400, width: 150, height: 20 },   // Left peak
      { x: 375, y: 250, width: 150, height: 20 },   // Summit area
      { x: 525, y: 400, width: 150, height: 20 },   // Right peak  
      { x: 675, y: 550, width: 150, height: 20 },   // Right slope
      { x: 400, y: 650, width: 800, height: 100 },  // Ground
    ];

    segments.forEach(segment => {
      const platform = this.platforms.create(segment.x, segment.y, null);
      platform.setSize(segment.width, segment.height);
      platform.setVisible(false); // Invisible collision box
      platform.refreshBody();
    });
  }

  private createPlayer() {
    console.log('Creating player with Phaser physics');
    
    // Create physics-enabled player
    this.player = this.physics.add.sprite(100, 400, 'logo');
    this.player.setDisplaySize(32, 32);
    this.player.setTint(0xff0000);
    
    // Configure physics
    this.player.setBounce(0.1);
    this.player.setCollideWorldBounds(true);
    
    // Set up collision with platforms
    this.physics.add.collider(this.player, this.platforms);
    
    console.log('Player created with Phaser physics');
  }

  private createUI() {
    console.log('Creating UI elements');
    
    this.statusDisplay = this.add.text(10, 10, 'Initializing...', {
      fontFamily: 'Arial',
      fontSize: '16px',
      color: '#ffff00',
      backgroundColor: '#000000aa',
      padding: { x: 8, y: 4 },
    });

    this.inputDisplay = this.add.text(10, 40, '', {
      fontFamily: 'Arial',
      fontSize: '16px',
      color: '#ffffff',
      backgroundColor: '#000000aa',
      padding: { x: 8, y: 4 },
    });

    this.playerCountDisplay = this.add.text(10, 70, '', {
      fontFamily: 'Arial',
      fontSize: '16px',
      color: '#ffffff',
      backgroundColor: '#000000aa',
      padding: { x: 8, y: 4 },
    });

    this.debugDisplay = this.add.text(10, 100, '', {
      fontFamily: 'Arial',
      fontSize: '14px',
      color: '#ffff00',
      backgroundColor: '#000000aa',
      padding: { x: 8, y: 4 },
    });

    const instructions = this.add.text(10, this.scale.height - 100, 
      'Controls: Arrow Keys ← → ↑ (Jump)\nEveryone controls the same character!\nReach the summit flag to win!', {
      fontFamily: 'Arial',
      fontSize: '14px',
      color: '#ffffff',
      backgroundColor: '#000000aa',
      padding: { x: 8, y: 4 },
    });
    instructions.setScrollFactor(0);
  }

  private setupInput() {
    console.log('Setting up input handling');
    
    this.keys = this.input.keyboard?.createCursorKeys() as Phaser.Types.Input.Keyboard.CursorKeys;
    
    if (!this.keys) {
      console.error('Failed to create keyboard input');
      return;
    }

    console.log('Input setup complete');
  }

  private setupPhysics() {
    console.log('Setting up Phaser physics');
    
    // Configure world physics
    this.physics.world.setBounds(0, 0, 800, 700);
    this.physics.world.gravity.y = 500; // Enable gravity
  }

  private startGameLoop() {
    console.log('Starting game loop');
    
    if (this.serverConnected) {
      // Network mode - sync with other players
      this.inputTimer = this.time.addEvent({
        delay: 200, // Send input updates every 200ms
        callback: () => this.submitInput(),
        loop: true,
      });

      this.stateTimer = this.time.addEvent({
        delay: 200, // Get community input every 200ms
        callback: () => this.fetchCommunityInput(),
        loop: true,
      });
    }

    // Update debug info every second
    this.debugTimer = this.time.addEvent({
      delay: 1000,
      callback: () => this.updateDebugInfo(),
      loop: true,
    });
  }

  private checkCurrentInput(): PlayerInput {
    if (!this.keys) {
      return { left: false, right: false, jump: false, timestamp: Date.now() };
    }

    const left = this.keys.left?.isDown || false;
    const right = this.keys.right?.isDown || false;
    const jump = this.keys.up?.isDown || this.keys.space?.isDown || false;
    
    return {
      left,
      right,
      jump,
      timestamp: Date.now(),
    };
  }

  private async submitInput() {
    if (this.gameComplete || !this.serverConnected) return;

    const currentInput = this.checkCurrentInput();
    
    // Only submit if there's actual input
    if (!currentInput.left && !currentInput.right && !currentInput.jump) {
      return;
    }

    try {
      const startTime = Date.now();
      
      const response = await fetch('/api/submit-input', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(currentInput),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const ping = Date.now() - startTime;
      this.debugInfo.ping = ping;
      this.debugInfo.inputsThisSecond++;
      
      console.log(`Input submitted: L=${currentInput.left}, R=${currentInput.right}, J=${currentInput.jump}, ping: ${ping}ms`);
      
    } catch (error) {
      console.error('Failed to submit input:', error);
      this.updateStatus('Connection lost');
      this.serverConnected = false;
      this.stopGameLoop();
    }
  }

  private async fetchCommunityInput() {
    if (this.gameComplete || !this.serverConnected) return;

    try {
      const response = await fetch('/api/community-input');
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();
      
      // Update community input for physics
      this.communityInput = {
        left: data.left || false,
        right: data.right || false,
        jump: data.jump || false,
        playerCount: data.playerCount || 0,
      };
      
      this.debugInfo.playersConnected = data.playerCount || 0;
      
    } catch (error) {
      console.error('Failed to fetch community input:', error);
      this.updateStatus('Connection lost');
      this.serverConnected = false;
      this.stopGameLoop();
    }
  }

  private stopGameLoop() {
    if (this.inputTimer) {
      this.inputTimer.destroy();
      this.inputTimer = null;
    }
    if (this.stateTimer) {
      this.stateTimer.destroy();
      this.stateTimer = null;
    }
    if (this.debugTimer) {
      this.debugTimer.destroy();
      this.debugTimer = null;
    }
  }

  private updateDebugInfo() {
    this.debugInfo.fps = Math.round(this.game.loop.actualFps);
    
    const debugText = [
      `FPS: ${this.debugInfo.fps}`,
      `Ping: ${this.debugInfo.ping}ms`,
      `Players: ${this.debugInfo.playersConnected}`,
      `Position: (${Math.round(this.player.x)}, ${Math.round(this.player.y)})`
    ].join(' | ');
    
    this.debugDisplay.setText(debugText);
    
    // Update input display
    const localInput = this.checkCurrentInput();
    const inputString = `Your Input: ${
      localInput.left ? '← ' : ''
    }${localInput.right ? '→ ' : ''
    }${localInput.jump ? '↑ ' : ''
    } | Community: ${
      this.communityInput.left ? '← ' : ''
    }${this.communityInput.right ? '→ ' : ''
    }${this.communityInput.jump ? '↑ ' : ''}`;
    
    this.inputDisplay.setText(inputString);
    this.playerCountDisplay.setText(`Players Connected: ${this.debugInfo.playersConnected}`);
    
    this.debugInfo.inputsThisSecond = 0;
  }

  private showWinScreen() {
    console.log('Game completed! Showing win screen');
    
    this.gameComplete = true;

    if (!this.winText) {
      this.winText = this.add.text(400, 300, 'MOUNTAIN CONQUERED!\nBy the power of Reddit!', {
        fontFamily: 'Arial Black',
        fontSize: '48px',
        color: '#ffff00',
        stroke: '#000000',
        strokeThickness: 6,
        align: 'center',
      });
      this.winText.setOrigin(0.5);
      this.winText.setScrollFactor(0);
    }

    this.time.delayedCall(5000, () => {
      this.resetGame();
    });
  }

  private async resetGame() {
    console.log('Resetting game');
    
    // Reset player position
    this.player.setPosition(100, 400);
    this.player.setVelocity(0, 0);
    
    this.gameComplete = false;
    if (this.winText) {
      this.winText.destroy();
      this.winText = null;
    }
    
    console.log('Game reset successfully');
  }

  update() {
    if (!this.player || this.gameComplete) return;

    // Apply Phaser physics-based movement
    const localInput = this.checkCurrentInput();
    
    // Combine local input with community input for movement
    const moveLeft = localInput.left || this.communityInput.left;
    const moveRight = localInput.right || this.communityInput.right;
    const shouldJump = localInput.jump || this.communityInput.jump;

    // Horizontal movement
    if (moveLeft) {
      this.player.setVelocityX(-200);
    } else if (moveRight) {
      this.player.setVelocityX(200);
    } else {
      this.player.setVelocityX(0);
    }

    // Jumping (only when on ground)
    if (shouldJump && this.player.body?.touching.down) {
      this.player.setVelocityY(-400);
    }

    // Check win condition (reached summit)
    if (this.player.x > 350 && this.player.x < 450 && this.player.y < 220 && !this.gameComplete) {
      this.showWinScreen();
    }
    
    // Update camera to follow player
    this.cameras.main.scrollY = Phaser.Math.Linear(
      this.cameras.main.scrollY, 
      Math.max(0, this.player.y - 400),
      0.05
    );
  }

  destroy() {
    this.stopGameLoop();
    super.destroy();
  }
}