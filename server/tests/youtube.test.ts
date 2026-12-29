import { describe, expect, it } from 'vitest';
import {
  extractYtInitialDataJson,
  isValidYouTubePlaylistId,
  parsePlaylistAtomFeed,
  parsePlaylistFromInitialData,
} from '../src/services/youtube.service.js';

describe('youtube.service playlist parsers', () => {
  it('validates YouTube playlist IDs strictly', () => {
    expect(isValidYouTubePlaylistId('PLillGF-RfqbY3c2r0htQyVbDJJoBFE6Rb')).toBe(true);
    expect(isValidYouTubePlaylistId('short')).toBe(false);
    expect(isValidYouTubePlaylistId('../evil?x=1')).toBe(false);
  });

  it('extracts ytInitialData JSON safely including braces inside strings', () => {
    const html = `
      <html><head><script>
      var ytInitialData = {"metadata":{"playlistMetadataRenderer":{"title":"DSA {2026}"}},"contents":{}};
      </script></head></html>
    `;
    const parsed = extractYtInitialDataJson(html) as {
      metadata: { playlistMetadataRenderer: { title: string } };
    };
    expect(parsed.metadata.playlistMetadataRenderer.title).toBe('DSA {2026}');
  });

  it('parses unique videos, durations, and continuation truncation from ytInitialData', () => {
    const data = {
      header: {
        playlistHeaderRenderer: {
          title: { simpleText: 'Full TypeScript' },
          ownerText: { runs: [{ text: 'Code Channel' }] },
        },
      },
      contents: [
        {
          playlistVideoRenderer: {
            videoId: 'dQw4w9WgXcQ',
            title: { runs: [{ text: 'Lesson 1: Intro' }] },
            lengthText: { simpleText: '12:34' },
            shortBylineText: { runs: [{ text: 'Code Channel' }] },
            thumbnail: {
              thumbnails: [{ url: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg' }],
            },
          },
        },
        {
          playlistVideoRenderer: {
            videoId: 'dQw4w9WgXcQ',
            title: { runs: [{ text: 'Duplicate Lesson 1' }] },
          },
        },
        {
          playlistVideoRenderer: {
            videoId: '9bZkp7q19f0',
            title: { simpleText: 'Lesson 2: Types' },
            lengthText: { simpleText: '18:05' },
          },
        },
        { continuationItemRenderer: {} },
      ],
    };

    const result = parsePlaylistFromInitialData('PLillGF-RfqbY3c2r0htQyVbDJJoBFE6Rb', data);
    expect(result.title).toBe('Full TypeScript');
    expect(result.author).toBe('Code Channel');
    expect(result.source).toBe('page');
    expect(result.truncated).toBe(true);
    expect(result.items).toHaveLength(2);
    expect(result.items[0]).toMatchObject({
      videoId: 'dQw4w9WgXcQ',
      title: 'Lesson 1: Intro',
      durationText: '12:34',
      position: 0,
    });
    expect(result.items[1]).toMatchObject({
      videoId: '9bZkp7q19f0',
      title: 'Lesson 2: Types',
      durationText: '18:05',
      position: 1,
    });
  });

  it('parses YouTube lockupViewModel playlists and continuationItemViewModel', () => {
    const data = {
      metadata: {
        playlistMetadataRenderer: { title: 'Complete C++ DSA Course' },
      },
      sidebar: {
        playlistSidebarRenderer: {
          items: [
            {},
            {
              playlistSidebarSecondaryInfoRenderer: {
                videoOwner: {
                  videoOwnerRenderer: {
                    title: { runs: [{ text: 'Apna College' }] },
                  },
                },
              },
            },
          ],
        },
      },
      contents: {
        twoColumnBrowseResultsRenderer: {
          tabs: [
            {
              tabRenderer: {
                content: {
                  sectionListRenderer: {
                    contents: [
                      {
                        itemSectionRenderer: {
                          contents: [
                            {
                              lockupViewModel: {
                                contentId: 'VTLCoHnyACE',
                                contentType: 'LOCKUP_CONTENT_TYPE_VIDEO',
                                metadata: {
                                  lockupMetadataViewModel: {
                                    title: { content: 'Lecture 1 : Flowchart & Pseudocode' },
                                  },
                                },
                                contentImage: {
                                  thumbnailViewModel: {
                                    image: {
                                      sources: [
                                        {
                                          url: 'https://i.ytimg.com/vi/VTLCoHnyACE/hqdefault.jpg',
                                        },
                                      ],
                                    },
                                    overlays: [
                                      {
                                        thumbnailBottomOverlayViewModel: {
                                          badges: [
                                            { thumbnailBadgeViewModel: { text: '1:25:52' } },
                                          ],
                                        },
                                      },
                                    ],
                                  },
                                },
                              },
                            },
                            {
                              lockupViewModel: {
                                contentId: 'PLfqMhTWNBT',
                                contentType: 'LOCKUP_CONTENT_TYPE_PLAYLIST',
                              },
                            },
                            { continuationItemViewModel: {} },
                          ],
                        },
                      },
                    ],
                  },
                },
              },
            },
          ],
        },
      },
    };

    const result = parsePlaylistFromInitialData('PLfqMhTWNBTe137I_EPQd34TsgV6IO55pt', data);
    expect(result.title).toBe('Complete C++ DSA Course');
    expect(result.author).toBe('Apna College');
    expect(result.source).toBe('page');
    expect(result.truncated).toBe(true);
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({
      videoId: 'VTLCoHnyACE',
      title: 'Lecture 1 : Flowchart & Pseudocode',
      durationText: '1:25:52',
      author: 'Apna College',
      position: 0,
    });
  });

  it('parses Atom RSS fallback feed and decodes XML entities', () => {
    const xml = `
      <feed>
        <title>Systems &amp; Networking</title>
        <author><name>Prof &apos;A&apos;</name></author>
        <entry>
          <yt:videoId>dQw4w9WgXcQ</yt:videoId>
          <title>TCP/IP &amp; Sockets</title>
          <author><name>Prof A</name></author>
        </entry>
        <entry>
          <yt:videoId>bad-id</yt:videoId>
          <title>Ignored</title>
        </entry>
      </feed>
    `;

    const result = parsePlaylistAtomFeed('PLillGF-RfqbY3c2r0htQyVbDJJoBFE6Rb', xml);
    expect(result.source).toBe('feed');
    expect(result.title).toBe('Systems & Networking');
    expect(result.items).toHaveLength(1);
    expect(result.items[0].title).toBe('TCP/IP & Sockets');
  });

  it('decodes decimal and hexadecimal Unicode entities without double-decoding ampersands', () => {
    const xml = `
      <feed>
        <title>Music &#127925; &#x1F3B5; &amp;#65;</title>
        <entry>
          <yt:videoId>abcdefghijk</yt:videoId>
          <title>Upper &#X1F600;</title>
        </entry>
      </feed>
    `;
    const result = parsePlaylistAtomFeed('PLillGF-RfqbY3c2r0htQyVbDJJoBFE6Rb', xml);
    expect(result.title).toBe('Music 🎵 🎵 &#65;');
    expect(result.items[0].title).toBe('Upper 😀');
  });
});
