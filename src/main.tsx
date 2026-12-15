import { createRoot } from 'react-dom/client';
import { hydrateFirebaseFromServer } from './firebase';
import App from './App.tsx';
import './index.css';

async function bootstrap() {
  await hydrateFirebaseFromServer();
  createRoot(document.getElementById('root')!).render(<App />);
}

void bootstrap();
