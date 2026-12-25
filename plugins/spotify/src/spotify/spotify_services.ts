/** Names of the Spotify internal services the plugin talks to. */
export const SpotifyServices = {
	player: 'PlayerAPI',
	playback: 'PlaybackAPI',
	library: 'LibraryAPI',
	playlist: 'PlaylistAPI',
	rootlist: 'RootlistAPI',
	likedSongsUri: 'LibraryLikedSongsUri',
	connect: 'ConnectAPI',
	connectTransfer: 'ConnectTransferAPI',
} as const;
