/**
 * Browser storage, used only for reader settings, collected pearls, the endings reached in each case and the dispensing
 * pharmacist's calls in each pathway, on the learner's own device.
 */
import { createStorage } from 'casebook-core';

export const storage = createStorage('casebook');
