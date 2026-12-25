/** Signals of the Spotify player that switch the current track between audio and video; `PlayerAPI` lists the one that applies and accepts it back. */
export const SpotifyMediaSignals = {
	switchToVideo: 'switch-to-video',
	switchToAudio: 'switch-to-audio',
} as const;
