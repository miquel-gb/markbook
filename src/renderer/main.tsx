import '@fontsource-variable/inter';
import './styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { ManualPage } from './components/Manual';
import { bootstrap } from './bootstrap';
import { loadCanvasFonts } from './canvas/fonts';

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Missing #root element');

if (window.location.hash === '#manual') {
  // The manual window: the same bundle, without the app's state or start-up.
  createRoot(rootElement).render(
    <StrictMode>
      <ManualPage />
    </StrictMode>,
  );
} else {
  // Konva measures text when drawing, so wait for Inter before the first render.
  void loadCanvasFonts().then(() => {
    createRoot(rootElement).render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
    void bootstrap();
  });
}
