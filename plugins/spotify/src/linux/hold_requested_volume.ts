import type { SpotifyAppVolume } from '../audio/spotify_app_volume';

const HOLD_MILLISECONDS = 1_000;

type RequestedVolume = Readonly<{ volume: number; expiresAt: number }>;

/**
 * Reads the level last set for a moment, since the reported one is updated asynchronously:
 * without it, quick dial ticks would start from a stale level and be lost. An unknown level stays unknown.
 */
export function holdRequestedVolume(
	appVolume: SpotifyAppVolume,
	now: () => number
): SpotifyAppVolume {
	let requested: RequestedVolume | undefined;
	return {
		read: () => {
			const reported = appVolume.read();
			if (reported === undefined) {
				requested = undefined;
				return undefined;
			}
			return requested !== undefined && now() < requested.expiresAt
				? requested.volume
				: reported;
		},
		set: async (volume) => {
			await appVolume.set(volume);
			requested = { volume, expiresAt: now() + HOLD_MILLISECONDS };
		},
	};
}
