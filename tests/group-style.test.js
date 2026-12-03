import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('group icons use a restrained dock surface', async () => {
    const stylesheet = await readFile(new URL('../stylesheet.css', import.meta.url), 'utf8');

    assert.match(stylesheet, /\.dockfold-group\s*\{/);
    assert.match(stylesheet, /background-color:\s*rgba\(255,\s*255,\s*255,\s*0\.08\)/);
    assert.match(stylesheet, /border:\s*1px\s+solid\s+rgba\(255,\s*255,\s*255,\s*0\.12\)/);
    assert.match(stylesheet, /border-radius:\s*10px/);
});

test('group buttons retain the stock tile class', async () => {
    const source = await readFile(new URL('../src/group-view.ts', import.meta.url), 'utf8');

    assert.match(source, /style_class:\s*'overview-tile dockfold-group'/);
});

test('group styling leaves the drop cue available', async () => {
    const stylesheet = await readFile(new URL('../stylesheet.css', import.meta.url), 'utf8');

    assert.match(stylesheet, /\.dockfold-drop-target \.overview-icon\s*\{/);
});

test('group hover fill is only slightly stronger', async () => {
    const stylesheet = await readFile(new URL('../stylesheet.css', import.meta.url), 'utf8');

    assert.match(stylesheet, /background-color:\s*rgba\(255,\s*255,\s*255,\s*0\.08\)/);
    assert.match(stylesheet, /\.dockfold-group:hover[\s\S]*background-color:\s*rgba\(255,\s*255,\s*255,\s*0\.12\)/);
});

test('group hover border stays restrained', async () => {
    const stylesheet = await readFile(new URL('../stylesheet.css', import.meta.url), 'utf8');

    assert.match(stylesheet, /\.dockfold-group:hover[\s\S]*border-color:\s*rgba\(255,\s*255,\s*255,\s*0\.18\)/);
});

test('group focus remains visible', async () => {
    const stylesheet = await readFile(new URL('../stylesheet.css', import.meta.url), 'utf8');

    assert.match(stylesheet, /\.dockfold-group:focus[\s\S]*border-color:\s*rgba\(255,\s*255,\s*255,\s*0\.2\)/);
});

test('group surface transitions quickly', async () => {
    const stylesheet = await readFile(new URL('../stylesheet.css', import.meta.url), 'utf8');

    assert.match(stylesheet, /transition-duration:\s*120ms/);
});

test('group transition only covers surface colors', async () => {
    const stylesheet = await readFile(new URL('../stylesheet.css', import.meta.url), 'utf8');

    assert.match(stylesheet, /transition-property:\s*background-color,\s*border-color/);
});

test('group surface uses a compact radius', async () => {
    const stylesheet = await readFile(new URL('../stylesheet.css', import.meta.url), 'utf8');

    assert.match(stylesheet, /border-radius:\s*10px/);
});

test('group buttons keep an accessible name', async () => {
    const source = await readFile(new URL('../src/group-view.ts', import.meta.url), 'utf8');

    assert.match(source, /accessible_name:\s*name/);
});

test('group buttons remain keyboard focusable', async () => {
    const source = await readFile(new URL('../src/group-view.ts', import.meta.url), 'utf8');

    assert.match(source, /can_focus:\s*true/);
});

test('group buttons retain hover tracking', async () => {
    const source = await readFile(new URL('../src/group-view.ts', import.meta.url), 'utf8');

    assert.match(source, /track_hover:\s*true/);
});

test('group buttons still toggle their popup', async () => {
    const source = await readFile(new URL('../src/group-view.ts', import.meta.url), 'utf8');

    assert.match(source, /button\.connect\('clicked', \(\) => menu\.toggle\(\)\)/);
});

test('group previews stay inside the styled button', async () => {
    const source = await readFile(new URL('../src/group-view.ts', import.meta.url), 'utf8');

    assert.match(source, /child:\s*this\.\#preview/);
});

test('group surface keeps native drop highlighting', async () => {
    const stylesheet = await readFile(new URL('../stylesheet.css', import.meta.url), 'utf8');

    assert.match(stylesheet, /box-shadow:\s*inset 0 0 0 2px -st-accent-color/);
});

test('group buttons keep their stable actor name', async () => {
    const source = await readFile(new URL('../src/group-view.ts', import.meta.url), 'utf8');

    assert.match(source, /name:\s*'dockfold-group'/);
});

test('group previews retain the native icon style', async () => {
    const source = await readFile(new URL('../src/group-view.ts', import.meta.url), 'utf8');

    assert.match(source, /style_class:\s*'overview-icon'/);
});

test('group previews continue to follow dock icon size', async () => {
    const source = await readFile(new URL('../src/group-view.ts', import.meta.url), 'utf8');

    assert.match(source, /style:\s*`width:\s*\$\{size\}px; height:\s*\$\{size\}px;`/);
});

test('group buttons continue to fill their dock slot', async () => {
    const source = await readFile(new URL('../src/group-view.ts', import.meta.url), 'utf8');

    assert.match(source, /x_expand:\s*true/);
    assert.match(source, /y_expand:\s*true/);
});

test('group style checks remain runnable from the package scripts', async () => {
    const packageJson = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));

    assert.equal(packageJson.scripts['test:group-style'], 'node --test tests/group-style.test.js');
});

test('group idle surface avoids a heavy shadow', async () => {
    const stylesheet = await readFile(new URL('../stylesheet.css', import.meta.url), 'utf8');
    const baseStyle = stylesheet.split('.dockfold-group:hover', 1)[0];

    assert.doesNotMatch(baseStyle, /box-shadow:/);
});

test('extension loads the bundled stylesheet', async () => {
    const source = await readFile(new URL('../src/extension.ts', import.meta.url), 'utf8');

    assert.match(source, /theme\.load_stylesheet\(stylesheet\)/);
});

test('extension unloads the stylesheet on disable', async () => {
    const source = await readFile(new URL('../src/extension.ts', import.meta.url), 'utf8');

    assert.match(source, /theme\.unload_stylesheet\(this\.\#stylesheet\)/);
});

test('extension resolves the stylesheet from its install path', async () => {
    const source = await readFile(new URL('../src/extension.ts', import.meta.url), 'utf8');

    assert.match(source, /GLib\.build_filenamev\(\[this\.path, 'stylesheet\.css'\]\)/);
});
