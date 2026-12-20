import {test} from 'node:test';
import assert from 'node:assert/strict';
import {legible} from '../source/index.js';

const luminance = hex => {
	const [red, green, blue] = hex.match(/[\da-f]{2}/gv).map(channel => {
		const value = Number.parseInt(channel, 16) / 255;
		return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
	});
	return (0.2126 * red) + (0.7152 * green) + (0.0722 * blue);
};

const contrast = (first, second) => {
	const [light, dark] = [luminance(first), luminance(second)].toSorted((a, b) => b - a);
	return (light + 0.05) / (dark + 0.05);
};

const levels = ['00', '33', '80', 'c0', 'ff'];
const palette = levels.flatMap(red => levels.flatMap(green => levels.map(blue => `#${red}${green}${blue}`)));

test('legible() keeps colors that already have enough contrast', () => {
	assert.equal(legible('#ffffff', '#000000'), '#ffffff');
	assert.equal(legible('#FA0', '#000'), '#ffaa00');
	assert.equal(legible('#777777', '#000000', {ratio: 3}), '#777777');
});

test('legible() reaches the ratio for every combination', () => {
	const failures = palette.flatMap(background => palette
		.filter(color => contrast(legible(color, background), background) < 4.5)
		.map(color => `${color} on ${background}`));
	assert.deepEqual(failures, []);
});

test('legible() changes the color only as much as needed', () => {
	const result = legible('#0000ff', '#1e1e1e');
	const ratio = contrast(result, '#1e1e1e');
	assert.ok(ratio < 4.8, String(ratio));

	// It is still clearly a blue
	const [red, green, blue] = result.match(/[\da-f]{2}/gv).map(channel => Number.parseInt(channel, 16));
	assert.ok(blue > red + 60, result);
	assert.ok(blue > green + 60, result);
});

test('legible() goes lighter on dark and darker on light backgrounds', () => {
	assert.ok(luminance(legible('#808080', '#333333')) > luminance('#808080'));
	assert.ok(luminance(legible('#808080', '#eeeeee')) < luminance('#808080'));
});

test('legible() gives the best there is for an impossible ratio', () => {
	assert.equal(legible('#ff0000', '#808080', {ratio: 21}), '#000000');
	assert.equal(legible('#ff0000', '#404040', {ratio: 21}), '#ffffff');
});
