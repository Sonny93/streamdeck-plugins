import { describe, expect, it, vi } from 'vitest';

import { VolumeController } from '../actions/volume_controller';
import { buildFakeProcFileSystem } from './build_fake_proc_file_system';
import { buildRawSinkInput } from './build_raw_sink_input';
import { createPactlAudioMixer } from './create_pactl_audio_mixer';
import { createSpotifyVolumeMixer } from './create_spotify_volume_mixer';

const NATIVE_STREAM = buildRawSinkInput({
	index: 1,
	binary: 'spotify',
	applicationName: 'Spotify',
	volumePercents: [80, 80],
});
const VIDEO_STREAM = buildRawSinkInput({
	index: 2,
	binary: 'spotify',
	applicationName: 'Chromium',
	volumePercents: [40, 40],
});
const FIREFOX_STREAM = buildRawSinkInput({
	index: 3,
	binary: 'firefox',
	volumePercents: [50, 50],
});

function buildSetup(
	options: Readonly<{
		streams?: readonly unknown[];
		sliderVolume?: number | undefined;
		isSetRejected?: boolean;
		foreground?: string;
	}> = {}
) {
	const events: string[] = [];
	const clock = { now: 0 };
	const reported = {
		volume: 'sliderVolume' in options ? options.sliderVolume : 0.5,
	};
	const appVolume = {
		read: () => reported.volume,
		set: vi.fn((volume: number) => {
			if (options.isSetRejected === true) {
				return Promise.reject(new Error('not applied'));
			}
			events.push(`slider ${volume}`);
			return Promise.resolve();
		}),
	};
	const streams = options.streams ?? [
		NATIVE_STREAM,
		VIDEO_STREAM,
		FIREFOX_STREAM,
	];
	const pactl = createPactlAudioMixer({
		runCommand: ({ args }) => {
			if (args.includes('sink-inputs')) {
				return Promise.resolve(JSON.stringify(streams));
			}
			if (args.includes('clients')) {
				return Promise.resolve('[]');
			}
			events.push(args.join(' '));
			return Promise.resolve('');
		},
		readForegroundApp: () =>
			Promise.resolve({ imageName: options.foreground ?? 'spotify' }),
		procFileSystem: buildFakeProcFileSystem([]),
	});
	const mixer = createSpotifyVolumeMixer({
		mixer: pactl,
		spotifyImageName: 'spotify',
		appVolume,
		now: () => clock.now,
	});
	const controller = new VolumeController(mixer, 'spotify');
	return { controller, mixer, events, clock, reported };
}

describe('createSpotifyVolumeMixer', () => {
	it.each([
		{ kind: 'spotify' } as const,
		{ kind: 'focused' } as const,
		{ kind: 'app', imageName: 'Spotify.exe' } as const,
	])('should show the slider volume for the $kind target', async (target) => {
		const { controller } = buildSetup();

		expect((await controller.read(target, 'en')).volume).toBe(0.5);
	});

	it('should set the slider, then unmute, then put only the video stream at 100%', async () => {
		const { controller, events } = buildSetup();

		await controller.adjust({ kind: 'spotify' }, 1);

		expect(events).toStrictEqual([
			'slider 0.52',
			'set-sink-input-volume 2 100%',
			'set-sink-input-mute 1 0',
			'set-sink-input-mute 2 0',
		]);
	});

	it('should accumulate quick ticks while the reported volume is stale', async () => {
		const { controller, events } = buildSetup({ streams: [NATIVE_STREAM] });

		await controller.adjust({ kind: 'spotify' }, 1);
		await controller.adjust({ kind: 'spotify' }, 1);

		expect(events.filter((event) => event.startsWith('slider'))).toStrictEqual([
			'slider 0.52',
			'slider 0.54',
		]);
	});

	it('should show the reported volume again once the set one is no longer held', async () => {
		const { controller, clock, reported } = buildSetup();
		await controller.adjust({ kind: 'spotify' }, 1);
		reported.volume = 0.2;
		clock.now = 1_000;

		expect((await controller.read({ kind: 'spotify' }, 'en')).volume).toBe(0.2);
	});

	it('should touch no stream when the slider could not be set', async () => {
		const { controller, events } = buildSetup({ isSetRejected: true });

		await expect(controller.adjust({ kind: 'spotify' }, 1)).rejects.toThrow(
			'not applied'
		);
		expect(events).toStrictEqual([]);
	});

	it('should set the slider while Spotify plays no sound', async () => {
		const { controller, events } = buildSetup({ streams: [] });

		expect(await controller.adjust({ kind: 'spotify' }, -1)).toBe(true);
		expect(events).toStrictEqual(['slider 0.48']);
	});

	it('should set every stream through pactl while the slider volume is unknown', async () => {
		const { controller, events } = buildSetup({ sliderVolume: undefined });

		await controller.adjust({ kind: 'spotify' }, 1);

		expect(events).toStrictEqual([
			'set-sink-input-volume 1 82%',
			'set-sink-input-mute 1 0',
			'set-sink-input-volume 2 82%',
			'set-sink-input-mute 2 0',
		]);
	});

	it('should mute every Spotify stream without moving the slider', async () => {
		const { controller, events } = buildSetup();

		await controller.toggleMute({ kind: 'spotify' });

		expect(events).toStrictEqual([
			'set-sink-input-mute 1 1',
			'set-sink-input-mute 2 1',
		]);
	});

	it('should leave another app to pactl', async () => {
		const { controller, events } = buildSetup({ foreground: 'firefox' });

		await controller.adjust({ kind: 'focused' }, 1);

		expect(events).toStrictEqual([
			'set-sink-input-volume 3 52%',
			'set-sink-input-mute 3 0',
		]);
	});
});
