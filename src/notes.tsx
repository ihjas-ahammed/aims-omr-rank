import { createRoot } from 'react-dom/client';
import NoteCheckingGate from './components/lab/note-checking/NoteCheckingGate';
import './index.css';

// Note Checking without the rest of the web app, for the screen of the Android app (NotesActivity).
createRoot(document.getElementById('root')!).render(<NoteCheckingGate />);
