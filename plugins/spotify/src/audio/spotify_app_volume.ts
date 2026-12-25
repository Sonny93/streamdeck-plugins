/**
 * Spotify's own volume slider on this computer (0 to 1). `read` gives `undefined` while it is unknown
 * (no connection to Spotify, or the slider belongs to another Spotify Connect device); `set` never launches Spotify.
 */
export type SpotifyAppVolume = Readonly<{
	read: () => number | undefined;
	set: (volume: number) => Promise<void>;
}>;
