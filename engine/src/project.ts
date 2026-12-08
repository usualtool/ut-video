import { makeProject } from '@motion-canvas/core';
import './styles.css';
import generated from './scenes/generated?scene';
import generated_1 from './scenes/generated_1?scene';
import generated_2 from './scenes/generated_2?scene';
import generated_3 from './scenes/generated_3?scene';
import generated_4 from './scenes/generated_4?scene';
import generated_5 from './scenes/generated_5?scene';

export default makeProject({
  scenes: [generated, generated_1, generated_2, generated_3, generated_4, generated_5],
  width: 1080,
  height: 1920,
  background: '#050505',
});
