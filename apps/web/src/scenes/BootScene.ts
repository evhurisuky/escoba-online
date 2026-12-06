import Phaser from 'phaser';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  create(): void {
    // TODO(Etapa 4): sustituir por textos traducidos mediante claves de i18n.
    this.add
      .text(
        this.scale.width / 2,
        this.scale.height / 2,
        'Escoba Online',
        {
          fontFamily: 'sans-serif',
          fontSize: '48px',
          color: '#f4e7c5',
        },
      )
      .setOrigin(0.5);
  }
}
