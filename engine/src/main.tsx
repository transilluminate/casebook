import { render } from 'preact';
import 'casebook-core/fonts.css';
import 'casebook-core/tokens.css';
import './styles/index.css';
import { App } from './App.tsx';
import { drawn } from './loading.ts';
import { settings } from './settings.ts';

settings.apply();

render(<App />, document.getElementById('app')!);
drawn();
