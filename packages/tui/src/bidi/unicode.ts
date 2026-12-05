// Share the Unicode algorithm instance; bidi-js has no terminal dependencies.
import bidiFactory, { type Bidi } from "bidi-js";

// bidi-js 1.1 ships an ESM default declaration for its CJS factory. Node's actual default is the factory itself.
export const bidi = (bidiFactory as unknown as () => Bidi)();
