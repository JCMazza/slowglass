// expect: none -- a feature may use its own internals and another feature's public index
import { panel } from './ui/panel';
import { BETA } from '../beta/index';

export const ALPHA = `${panel()}:${BETA}`;
