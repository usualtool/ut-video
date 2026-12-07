import { makeProject } from '@motion-canvas/core';
import './styles.css';
import generated from './scenes/generated?scene';

export default makeProject({
  scenes: [generated],
  width: 1080,
  height: 1920,
  background: '#f7f9fc',
});