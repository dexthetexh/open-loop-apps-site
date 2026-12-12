import Phaser from 'phaser';
import { GameScene } from './scenes/GameScene';
import { ui } from './ui';
import { audio } from './audio';

ui.buildTouch();
const unlock = () => audio.unlock();
window.addEventListener('pointerdown', unlock, { once: false });
window.addEventListener('keydown', unlock, { once: false });

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: '#0b0f1f',
  scale: { mode: Phaser.Scale.RESIZE, width: window.innerWidth, height: window.innerHeight },
  render: { antialias: true, roundPixels: false, powerPreference: 'high-performance' },
  input: { activePointers: 3 },
  fps: { target: 60, forceSetTimeOut: false },
  scene: [GameScene],
  banner: false,
});
