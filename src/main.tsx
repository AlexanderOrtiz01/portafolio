// Only the faces the page uses: Inter 400 (text) and 600 (bold labels), JetBrains Mono 400,
// and Caveat 700 (handwriting, imported by SketchApp).
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '@fontsource/jetbrains-mono/400.css';
import './sketch.css';
import { createRoot } from 'react-dom/client';
import SketchApp from './SketchApp';
import { trackVisit } from './track';

createRoot(document.getElementById('root')!).render(<SketchApp />);
trackVisit();
