import { loadCatalog } from '../catalog.js';
import { loadEmails } from './emails.js';
import { loadMedia } from './media.js';
import { loadSettings } from './settings.js';
import { loadTexts } from './texts.js';

// Read everything the owner has edited. Called at start and after each save.
export function loadContent(db) {
  loadTexts(db);
  loadMedia(db);
  loadSettings(db);
  loadEmails(db);
  loadCatalog(db);
}
