import vm from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

import { buildPlatformExpression } from './build_platform_expression';
import { buildPlayerWatchBody } from './build_player_watch_body';
import { SpotifyPlayerBinding } from './spotify_player_binding';

type FakeImage = Readonly<{ url: string; label: string }>;
type FakeTrack = Readonly<{
	uri: string;
	name: string;
	artists?: readonly Readonly<{ name: string }>[];
	images?: readonly FakeImage[];
	album?: Readonly<{ images: readonly FakeImage[] }>;
}>;
type FakePlayerState = Readonly<{
	isPaused: boolean;
	item: FakeTrack | null;
	duration?: number;
	positionAsOfTimestamp?: number;
	timestamp?: number;
	speed?: number;
	signals?: readonly string[] | null;
}>;

type FakeConnectState = Readonly<{
	activeDevice: Readonly<{ id: string; isLocal?: boolean }> | null;
}>;

function buildFakeConnect(initialState: FakeConnectState) {
	let connectState = initialState;
	let listener: () => void = () => undefined;
	const removeListener = vi.fn();
	const addListener = vi.fn((_event: string, callback: () => void) => {
		listener = callback;
		return removeListener;
	});
	return {
		service: {
			getState: () => connectState,
			getEvents: () => ({ addListener }),
		},
		addListener,
		removeListener,
		changeState: async (nextState: FakeConnectState): Promise<void> => {
			connectState = nextState;
			listener();
			await Promise.resolve();
		},
	};
}

function buildFakePage(
	initialState: FakePlayerState,
	connect?: Readonly<{ service: unknown }>,
	playback?: Readonly<{ service: unknown }>
) {
	let playerState = initialState;
	let listener: () => void = () => undefined;
	const removeListener = vi.fn();
	const addListener = vi.fn((_event: string, callback: () => void) => {
		listener = callback;
		return removeListener;
	});
	const player = {
		getState: () => playerState,
		getEvents: () => ({ addListener }),
	};
	const registryMap = new Map<symbol, unknown>([[Symbol('PlayerAPI'), player]]);
	if (connect !== undefined) {
		registryMap.set(Symbol('ConnectAPI'), connect.service);
	}
	if (playback !== undefined) {
		registryMap.set(Symbol('PlaybackAPI'), playback.service);
	}
	const registry = {
		_map: registryMap,
		resolve: (key: symbol): unknown => registryMap.get(key),
	};
	const platform = { getRegistry: () => registry };
	const reportedPayloads: unknown[] = [];
	const context = vm.createContext({
		Date,
		window: {
			[SpotifyPlayerBinding.name]: (payload: unknown) =>
				reportedPayloads.push(payload),
		},
		document: {
			getElementById: () => ({
				__reactContainerFake: { memoizedProps: { platform } },
			}),
		},
	});
	return {
		reportedPayloads,
		addListener,
		removeListener,
		runScript: (): Promise<unknown> =>
			vm.runInContext(buildPlatformExpression(buildPlayerWatchBody()), context),
		changeState: async (nextState: FakePlayerState): Promise<void> => {
			playerState = nextState;
			listener();
			await Promise.resolve();
		},
	};
}

function buildFakePlayback(initialVolume: number) {
	let listener: (event: unknown) => void = () => undefined;
	const removeListener = vi.fn();
	const addListener = vi.fn(
		(_event: string, callback: (event: unknown) => void) => {
			listener = callback;
			return removeListener;
		}
	);
	return {
		service: {
			getVolume: () => Promise.resolve(initialVolume),
			getEvents: () => ({ addListener }),
		},
		addListener,
		removeListener,
		changeVolume: async (volume: number, isLocal = true): Promise<void> => {
			listener({ data: { volume, isLocal } });
			await Promise.resolve();
		},
	};
}

const TRACK: FakeTrack = { uri: 'spotify:track:a', name: 'A' };
const PLAYING: FakePlayerState = {
	isPaused: false,
	item: TRACK,
	duration: 200_000,
	positionAsOfTimestamp: 1_000,
	timestamp: 5_000,
	speed: 1,
};

function trackOf(
	overrides: Readonly<Record<string, unknown>> = {}
): Record<string, unknown> {
	return {
		title: TRACK.name,
		artistNames: [],
		imageUrl: null,
		durationMilliseconds: 200_000,
		positionMilliseconds: 1_000,
		positionTimestamp: 5_000,
		playbackSpeed: 1,
		...overrides,
	};
}

function payloadOf(
	isPaused: boolean,
	trackUri: string | null,
	track: Record<string, unknown> | null = trackOf(),
	activeDeviceId: string | null = null,
	appVolume: number | null = null,
	playingMedia: 'audio' | 'video' | null = null
): string {
	return JSON.stringify({
		isPaused,
		trackUri,
		track,
		activeDeviceId,
		appVolume,
		playingMedia,
	});
}

function lastReport(page: Readonly<{ reportedPayloads: unknown[] }>): unknown {
	return JSON.parse(String(page.reportedPayloads.at(-1)));
}

describe('buildPlayerWatchBody', () => {
	it('should report the current state when injected', async () => {
		const page = buildFakePage(PLAYING);

		await page.runScript();

		expect(page.reportedPayloads).toEqual([payloadOf(false, TRACK.uri)]);
	});

	it('should report a null track when no track is loaded', async () => {
		const page = buildFakePage({ isPaused: true, item: null });

		await page.runScript();

		expect(page.reportedPayloads).toEqual([payloadOf(true, null, null)]);
	});

	it('should report the title, the artists and the playback speed of the track', async () => {
		const page = buildFakePage({
			...PLAYING,
			item: { ...TRACK, artists: [{ name: 'X' }, { name: 'Y' }] },
			speed: 1.5,
		});

		await page.runScript();

		expect(lastReport(page)).toEqual(
			JSON.parse(
				payloadOf(
					false,
					TRACK.uri,
					trackOf({ artistNames: ['X', 'Y'], playbackSpeed: 1.5 })
				)
			)
		);
	});

	it('should prefer the small image of the track', async () => {
		const page = buildFakePage({
			...PLAYING,
			item: {
				...TRACK,
				images: [
					{ url: 'spotify:image:large', label: 'large' },
					{ url: 'spotify:image:small', label: 'small' },
				],
			},
		});

		await page.runScript();

		expect(lastReport(page)).toMatchObject({
			track: { imageUrl: 'spotify:image:small' },
		});
	});

	it('should fall back on the album images', async () => {
		const page = buildFakePage({
			...PLAYING,
			item: {
				...TRACK,
				album: { images: [{ url: 'spotify:image:album', label: 'xlarge' }] },
			},
		});

		await page.runScript();

		expect(lastReport(page)).toMatchObject({
			track: { imageUrl: 'spotify:image:album' },
		});
	});

	it('should subscribe to the update event', async () => {
		const page = buildFakePage(PLAYING);

		await page.runScript();

		expect(page.addListener).toHaveBeenCalledWith(
			'update',
			expect.any(Function)
		);
	});

	it('should report again when an update changes the state', async () => {
		const page = buildFakePage(PLAYING);
		await page.runScript();

		await page.changeState({ ...PLAYING, isPaused: true });

		expect(page.reportedPayloads).toEqual([
			payloadOf(false, TRACK.uri),
			payloadOf(true, TRACK.uri),
		]);
	});

	it('should report again when the playback position jumps', async () => {
		const page = buildFakePage(PLAYING);
		await page.runScript();

		await page.changeState({
			...PLAYING,
			positionAsOfTimestamp: 90_000,
			timestamp: 9_000,
		});

		expect(page.reportedPayloads).toHaveLength(2);
	});

	it('should not report again when an update leaves the state unchanged', async () => {
		const page = buildFakePage(PLAYING);
		await page.runScript();

		await page.changeState({ ...PLAYING, item: { ...TRACK } });

		expect(page.reportedPayloads).toEqual([payloadOf(false, TRACK.uri)]);
	});

	it('should replace its listener when injected twice', async () => {
		const page = buildFakePage(PLAYING);

		await page.runScript();
		await page.runScript();

		expect(page.addListener).toHaveBeenCalledTimes(2);
		expect(page.removeListener).toHaveBeenCalledTimes(1);
	});

	it('should re-send the current state when injected twice', async () => {
		const page = buildFakePage(PLAYING);

		await page.runScript();
		await page.runScript();

		expect(page.reportedPayloads).toEqual([
			payloadOf(false, TRACK.uri),
			payloadOf(false, TRACK.uri),
		]);
	});

	it('should report the Spotify Connect device that plays', async () => {
		const connect = buildFakeConnect({ activeDevice: { id: 'phone' } });
		const page = buildFakePage(PLAYING, connect);

		await page.runScript();

		expect(page.reportedPayloads).toEqual([
			payloadOf(false, TRACK.uri, trackOf(), 'phone'),
		]);
	});

	it('should report again when playback moves to another device', async () => {
		const connect = buildFakeConnect({ activeDevice: { id: 'phone' } });
		const page = buildFakePage(PLAYING, connect);
		await page.runScript();

		await connect.changeState({ activeDevice: { id: 'local_device' } });

		expect(page.reportedPayloads).toEqual([
			payloadOf(false, TRACK.uri, trackOf(), 'phone'),
			payloadOf(false, TRACK.uri, trackOf(), 'local_device'),
		]);
	});

	it('should report a null device when no device plays', async () => {
		const page = buildFakePage(
			PLAYING,
			buildFakeConnect({ activeDevice: null })
		);

		await page.runScript();

		expect(lastReport(page)).toMatchObject({ activeDeviceId: null });
	});

	it('should replace its Spotify Connect listener when injected twice', async () => {
		const connect = buildFakeConnect({ activeDevice: null });
		const page = buildFakePage(PLAYING, connect);

		await page.runScript();
		await page.runScript();

		expect(connect.addListener).toHaveBeenCalledTimes(2);
		expect(connect.removeListener).toHaveBeenCalledTimes(1);
	});

	it('should report the level of the volume slider', async () => {
		const page = buildFakePage(PLAYING, undefined, buildFakePlayback(0.4));

		await page.runScript();

		expect(lastReport(page)).toMatchObject({ appVolume: 0.4 });
	});

	it('should report again when the volume slider moves', async () => {
		const playback = buildFakePlayback(0.4);
		const page = buildFakePage(PLAYING, undefined, playback);
		await page.runScript();

		await playback.changeVolume(0.6);

		expect(lastReport(page)).toMatchObject({ appVolume: 0.6 });
	});

	it('should report no level when Spotify has no volume to give', async () => {
		const page = buildFakePage(PLAYING, undefined, buildFakePlayback(-1));

		await page.runScript();

		expect(lastReport(page)).toMatchObject({ appVolume: null });
	});

	it('should report no level when the slider belongs to a remote device', async () => {
		const playback = buildFakePlayback(0.4);
		const page = buildFakePage(PLAYING, undefined, playback);
		await page.runScript();

		await playback.changeVolume(0.6, false);

		expect(lastReport(page)).toMatchObject({ appVolume: null });
	});

	it('should report no level when a remote device plays', async () => {
		const connect = buildFakeConnect({
			activeDevice: { id: 'phone', isLocal: false },
		});
		const page = buildFakePage(PLAYING, connect, buildFakePlayback(0.4));

		await page.runScript();

		expect(lastReport(page)).toMatchObject({ appVolume: null });
	});

	it('should replace its volume listener when injected twice', async () => {
		const playback = buildFakePlayback(0.4);
		const page = buildFakePage(PLAYING, undefined, playback);

		await page.runScript();
		await page.runScript();

		expect(playback.addListener).toHaveBeenCalledTimes(2);
		expect(playback.removeListener).toHaveBeenCalledTimes(1);
	});

	it('should report the audio when the track can switch to its video', async () => {
		const page = buildFakePage({ ...PLAYING, signals: ['switch-to-video'] });

		await page.runScript();

		expect(lastReport(page)).toMatchObject({ playingMedia: 'audio' });
	});

	it('should report the video when the track can switch back to its audio', async () => {
		const page = buildFakePage({
			...PLAYING,
			signals: ['switch-to-video', 'switch-to-audio'],
		});

		await page.runScript();

		expect(lastReport(page)).toMatchObject({ playingMedia: 'video' });
	});

	it('should report no media when the player has no signals', async () => {
		const page = buildFakePage({ ...PLAYING, signals: null });

		await page.runScript();

		expect(lastReport(page)).toMatchObject({ playingMedia: null });
	});

	it('should report again when the signals change', async () => {
		const page = buildFakePage({ ...PLAYING, signals: ['switch-to-video'] });
		await page.runScript();

		await page.changeState({ ...PLAYING, signals: ['switch-to-audio'] });

		expect(page.reportedPayloads).toHaveLength(2);
		expect(lastReport(page)).toMatchObject({ playingMedia: 'video' });
	});
});
