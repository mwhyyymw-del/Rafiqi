import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { initInteractiveButtons } from './utils/interactiveButtons';

initInteractiveButtons();

createRoot(document.getElementById('root')!).render(<App />);
