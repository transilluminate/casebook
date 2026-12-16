import { render } from 'preact';
import '../../design/fonts.css';
import '../../design/tokens.css';
import './styles.css';
import { App } from './App.tsx';
import { applySettings } from './settings.ts';

applySettings();

render(<App />, document.getElementById('app')!);
