import { render } from 'preact';
import 'casebook-core/fonts.css';
import 'casebook-core/tokens.css';
import './styles/index.css';
import { App } from './App.tsx';
import { applySettings } from './settings.ts';

applySettings();

render(<App />, document.getElementById('app')!);
