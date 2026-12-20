import ansiStyles from '#ansi-styles';

const toLinear = channel => {
	const value = channel / 255;
	return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
};

const fromLinear = value => Math.round(255 * (value <= 0.0031308 ? value * 12.92 : (1.055 * (value ** (1 / 2.4))) - 0.055));

// https://bottosson.github.io/posts/oklab/
const linearToOklab = ([red, green, blue]) => {
	const l = Math.cbrt((0.4122214708 * red) + (0.5363325363 * green) + (0.0514459929 * blue));
	const m = Math.cbrt((0.2119034982 * red) + (0.6806995451 * green) + (0.1073969566 * blue));
	const s = Math.cbrt((0.0883024619 * red) + (0.2817188376 * green) + (0.6299787005 * blue));

	return [
		(0.2104542553 * l) + (0.793617785 * m) - (0.0040720468 * s),
		(1.9779984951 * l) - (2.428592205 * m) + (0.4505937099 * s),
		(0.0259040371 * l) + (0.7827717662 * m) - (0.808675766 * s),
	];
};

const oklabToLinear = (lightness, a, b) => {
	const l = (lightness + (0.3963377774 * a) + (0.2158037573 * b)) ** 3;
	const m = (lightness - (0.1055613458 * a) - (0.0638541728 * b)) ** 3;
	const s = (lightness - (0.0894841775 * a) - (1.291485548 * b)) ** 3;

	return [
		(4.0767416621 * l) - (3.3077115913 * m) + (0.2309699292 * s),
		(-1.2684380046 * l) + (2.6097574011 * m) - (0.3413193965 * s),
		(-0.0041960863 * l) - (0.7034186147 * m) + (1.707614701 * s),
	];
};

const luminance = rgb => {
	const [red, green, blue] = rgb.map(channel => toLinear(channel));
	return (0.2126 * red) + (0.7152 * green) + (0.0722 * blue);
};

// https://www.w3.org/TR/WCAG22/#dfn-contrast-ratio
const contrastRatio = (first, second) => {
	const [dark, light] = [luminance(first), luminance(second)].toSorted((a, b) => a - b);
	return (light + 0.05) / (dark + 0.05);
};

const toHex = rgb => '#' + rgb.map(channel => channel.toString(16).padStart(2, '0')).join('');

const isInGamut = linear => linear.every(value => value >= -0.0001 && value <= 1.0001);

// Very light and dark colors can't be vivid, so use as much of the color as the screen can show.
const withLightness = (lightness, a, b) => {
	for (let chroma = 1; chroma > 0; chroma -= 0.02) {
		const linear = oklabToLinear(lightness, a * chroma, b * chroma);
		if (isInGamut(linear)) {
			return linear.map(value => fromLinear(Math.min(1, Math.max(0, value))));
		}
	}

	const gray = fromLinear(lightness ** 3);
	return [gray, gray, gray];
};

export default function legible(color, background, {ratio = 4.5} = {}) {
	const rgb = ansiStyles.hexToRgb(color);
	const backgroundRgb = ansiStyles.hexToRgb(background);

	if (contrastRatio(rgb, backgroundRgb) >= ratio) {
		return toHex(rgb);
	}

	// OKLab separates lightness from hue as the eye does, so a blue stays blue instead of turning purple. Search outwards from the original lightness to change the color as little as possible.
	const [lightness, a, b] = linearToOklab(rgb.map(channel => toLinear(channel)));
	for (let distance = 0.005; distance < 1; distance += 0.005) {
		const match = [lightness + distance, lightness - distance]
			.filter(value => value >= 0 && value <= 1)
			.map(value => withLightness(value, a, b))
			.find(candidate => contrastRatio(candidate, backgroundRgb) >= ratio);

		if (match) {
			return toHex(match);
		}
	}

	// No color of this hue reaches the ratio, and nothing has more contrast than black or white.
	const [black, white] = [[0, 0, 0], [255, 255, 255]];
	return toHex(contrastRatio(black, backgroundRgb) > contrastRatio(white, backgroundRgb) ? black : white);
}
