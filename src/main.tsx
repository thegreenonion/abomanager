import React from 'react';
import {createRoot} from 'react-dom/client';
import App from './app/App';
import './style.css';
import './app/dashboard-layout.css';
import './app/motion.css';

createRoot(document.getElementById('root')!).render(<React.StrictMode><App/></React.StrictMode>);
