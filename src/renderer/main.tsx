import '@fontsource-variable/inter';
import './styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { bootstrap } from './bootstrap';
import { loadCanvasFonts } from './canvas/fonts';

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Missing #root element');

// Konva measures text when drawing, so wait for Inter before the first render.
void loadCanvasFonts().then(() => {
  createRoot(rootElement).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  void bootstrap();
});
