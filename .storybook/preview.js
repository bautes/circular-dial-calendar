import { action } from 'storybook/actions';
import '../src/styles.css';
import './preview.css';

/**
 * Every story logs its dial's events into the Storybook Actions panel, so the
 * `cc:tick` stream is inspectable without opening the page's own log. The panel
 * receives `event.detail`, which is the payload the component documents.
 */
function withEventActions(storyFn, context) {
  const node = storyFn(context);
  for (const host of node?.querySelectorAll?.('.cc') ?? []) {
    const tick = action('cc:tick');
    const change = action('cc:change');
    host.__dial?.on('tick', (event) => tick(event.detail));
    host.__dial?.on('change', (event) => change(event.detail));
  }
  return node;
}

export const decorators = [withEventActions];

export const parameters = {
  layout: 'centered',
  controls: { expanded: true },
  options: { storySort: { order: ['Dial', 'Events', 'Styles'] } },
};
