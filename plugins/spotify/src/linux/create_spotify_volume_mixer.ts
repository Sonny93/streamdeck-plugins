import type { AudioApp } from '../audio/audio_app';
import type { AudioMixer } from '../audio/audio_mixer';
import { formatAppDisplayName } from '../audio/format_app_display_name';
import { isSameImageName } from '../audio/is_same_image_name';
import type { SpotifyAppVolume } from '../audio/spotify_app_volume';
import type { PactlAudioMixer } from './create_pactl_audio_mixer';
import { holdRequestedVolume } from './hold_requested_volume';

const SLIDER_STREAM_APPLICATION_NAME = 'Spotify';

type SpotifyVolumeMixerOptions = Readonly<{
	mixer: PactlAudioMixer;
	spotifyImageName: string;
	appVolume: SpotifyAppVolume;
	now?: () => number;
}>;

function showSliderVolume(
	apps: readonly AudioApp[],
	spotifyImageName: string,
	volume: number
): AudioApp[] {
	const isSpotify = (app: AudioApp): boolean =>
		isSameImageName(app.imageName, spotifyImageName);
	if (apps.some(isSpotify)) {
		return apps.map((app) => (isSpotify(app) ? { ...app, volume } : app));
	}
	const silentSpotify = {
		imageName: spotifyImageName,
		displayName: formatAppDisplayName(spotifyImageName),
		volume,
		isMuted: false,
		processIds: [],
	};
	return [...apps, silentSpotify].sort((first, second) =>
		first.displayName.localeCompare(second.displayName)
	);
}

/**
 * Makes the volume of Spotify, on Linux, be the one of its own slider, and leaves every other app to the pactl mixer.
 * Spotify plays tracks through a stream whose volume is the slider itself, and music videos through another one
 * that would attenuate a second time: once the slider is set, the latter is put at 100 %, never before, so nothing gets loud.
 * The stream of the slider is never set to 100 %, which would raise it. While the slider level is unknown, pactl does it all.
 */
export function createSpotifyVolumeMixer(
	options: SpotifyVolumeMixerOptions
): AudioMixer {
	const { mixer, spotifyImageName } = options;
	const slider = holdRequestedVolume(
		options.appVolume,
		options.now ?? Date.now
	);
	const setSliderVolume = async (volume: number): Promise<void> => {
		await slider.set(volume);
		await mixer.setSecondaryStreamsToFullVolume(
			spotifyImageName,
			SLIDER_STREAM_APPLICATION_NAME
		);
	};
	return {
		listApps: async () => {
			const apps = await mixer.listApps();
			const volume = slider.read();
			return volume === undefined
				? apps
				: showSliderVolume(apps, spotifyImageName, volume);
		},
		updateApp: async (imageName, change) => {
			const { volume, ...streamChange } = change;
			if (
				volume === undefined ||
				!isSameImageName(imageName, spotifyImageName) ||
				slider.read() === undefined
			) {
				return mixer.updateApp(imageName, change);
			}
			await setSliderVolume(volume);
			if (streamChange.isMuted !== undefined) {
				await mixer.updateApp(imageName, streamChange);
			}
			return true;
		},
		readForegroundApp: mixer.readForegroundApp,
	};
}
