import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import PokemonCollectionApp from './PokemonCollectionApp.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <PokemonCollectionApp />
  </StrictMode>
);
