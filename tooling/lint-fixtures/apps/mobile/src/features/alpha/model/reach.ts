// expect: boundaries/dependencies -- reaching into another feature's internals
import { secret } from '../../beta/ui/secret';

export const reach = secret;
