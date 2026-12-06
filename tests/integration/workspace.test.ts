import { describe, expect, it } from 'vitest';

import { PACKAGE_NAME as BOT_AI } from '@escoba/bot-ai';
import { PACKAGE_NAME as GAME_CORE } from '@escoba/game-core';
import { PACKAGE_NAME as PROTOCOL } from '@escoba/protocol';
import { PACKAGE_NAME as SHARED } from '@escoba/shared';

describe('workspace', () => {
  it('resuelve los paquetes compartidos', () => {
    expect([GAME_CORE, BOT_AI, PROTOCOL, SHARED]).toEqual([
      '@escoba/game-core',
      '@escoba/bot-ai',
      '@escoba/protocol',
      '@escoba/shared',
    ]);
  });
});
