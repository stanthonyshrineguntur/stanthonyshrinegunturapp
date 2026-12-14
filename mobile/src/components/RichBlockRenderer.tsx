import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';
import { WebView } from 'react-native-webview';
import { useShrine } from '../data/shrineStore';
import { getPalette, ShrineColors, shrineText } from '../theme/tokens';
import type { AccordionSubItem, ContentBlock } from '../types/shrine';
import { AnimatedEntrance, triggerHaptic } from './AdaptiveChrome';

function isSocialIconBlock(
  block: ContentBlock
): block is Extract<ContentBlock, { type: 'image' }> {
  return (
    block.type === 'image' &&
    Boolean(block.link_url) &&
    (block.width || 800) <= 96 &&
    (block.height || 500) <= 96
  );
}

type RenderEntry =
  | { kind: 'single'; block: ContentBlock; index: number }
  | {
      kind: 'socialRow';
      items: Array<Extract<ContentBlock, { type: 'image' }>>;
      index: number;
    };

function groupRenderEntries(blocks: ContentBlock[]): RenderEntry[] {
  const entries: RenderEntry[] = [];
  let i = 0;
  while (i < blocks.length) {
    if (isSocialIconBlock(blocks[i])) {
      const group: Array<Extract<ContentBlock, { type: 'image' }>> = [];
      const startIdx = i;
      while (i < blocks.length && isSocialIconBlock(blocks[i])) {
        group.push(blocks[i] as Extract<ContentBlock, { type: 'image' }>);
        i += 1;
      }
      entries.push({ kind: 'socialRow', items: group, index: startIdx });
    } else {
      entries.push({ kind: 'single', block: blocks[i], index: i });
      i += 1;
    }
  }
  return entries;
}

export function RichBlockRenderer({
  blocks,
  expandAllState,
  nested = false,
}: {
  blocks: ContentBlock[];
  expandAllState?: boolean | null;
  nested?: boolean;
}) {
  const [zoomAsset, setZoomAsset] = useState<string | null>(null);
  const { resolveAsset } = useShrine();
  const entries = useMemo(() => groupRenderEntries(blocks), [blocks]);

  return (
    <View style={styles.container}>
      {entries.map((entry) => {
        if (entry.kind === 'socialRow') {
          return (
            <SocialIconRow
              key={`social-${entry.index}`}
              items={entry.items}
            />
          );
        }
        return (
          <BlockItem
            key={`${entry.block.type}-${entry.index}`}
            block={entry.block}
            index={entry.index}
            expandAllState={expandAllState}
            nested={nested}
            onZoomImage={(asset) => setZoomAsset(asset)}
          />
        );
      })}

      <Modal
        visible={Boolean(zoomAsset)}
        transparent
        animationType="fade"
        onRequestClose={() => setZoomAsset(null)}
      >
        <View style={styles.modalOverlay}>
          <Pressable
            style={styles.modalClose}
            onPress={() => setZoomAsset(null)}
            accessibilityLabel="Close image preview"
          >
            <Ionicons name="close" size={26} color="#FFFFFF" />
          </Pressable>
          {zoomAsset ? (
            <Image
              source={resolveAsset(zoomAsset) ?? undefined}
              style={styles.modalImg}
              contentFit="contain"
            />
          ) : null}
        </View>
      </Modal>
    </View>
  );
}

function SocialIconRow({
  items,
}: {
  items: Array<Extract<ContentBlock, { type: 'image' }>>;
}) {
  const { resolveAsset, isDark } = useShrine();
  const palette = getPalette(isDark);

  return (
    <View style={styles.socialRow}>
      {items.map((blk, i) => {
        const src = resolveAsset(blk.asset);
        if (!src || !blk.link_url) return null;
        return (
          <Pressable
            key={`${blk.asset}-${i}`}
            onPress={() => {
              triggerHaptic('light');
              WebBrowser.openBrowserAsync(blk.link_url!).catch(() =>
                Linking.openURL(blk.link_url!)
              );
            }}
            style={[
              styles.socialChip,
              {
                backgroundColor: palette.surfaceTonal,
                borderColor: palette.border,
              },
            ]}
          >
            <View style={styles.socialImgBox}>
              <Image
                source={src}
                style={styles.socialImg}
                contentFit="contain"
              />
            </View>
            <Text
              style={[
                shrineText(13, 'semiBold', 1, {
                  role: 'label',
                  sample: 'YouTube',
                }),
                { color: palette.ink },
              ]}
            >
              {blk.link_url.includes('youtube')
                ? 'YouTube'
                : blk.link_url.includes('facebook')
                  ? 'Facebook'
                  : blk.link_url.includes('instagram')
                    ? 'Instagram'
                    : 'Link'}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function BlockItem({
  block,
  index,
  expandAllState,
  nested = false,
  onZoomImage,
}: {
  block: ContentBlock;
  index: number;
  expandAllState?: boolean | null;
  nested?: boolean;
  onZoomImage: (asset: string) => void;
}) {
  const router = useRouter();
  const { width: screenWidth } = useWindowDimensions();
  const { fontScale, resolveAsset, language, isDark } = useShrine();
  const palette = getPalette(isDark);

  const openExternal = async (url: string) => {
    triggerHaptic('light');
    if (url.startsWith('mailto:') || url.startsWith('tel:')) {
      await Linking.openURL(url).catch(() => {});
      return;
    }
    await WebBrowser.openBrowserAsync(url).catch(() => Linking.openURL(url));
  };

  if (block.type === 'hero') {
    const src = resolveAsset(block.asset);
    const align = block.align || 'center';
    return (
      <AnimatedEntrance delay={20}>
        <View style={styles.heroCard}>
          {src ? (
            <Image source={src} style={styles.heroImg} contentFit="cover" />
          ) : (
            <View style={[styles.heroImg, { backgroundColor: ShrineColors.black }]} />
          )}
          <View style={styles.heroScrim} />
          <View style={styles.heroContent}>
            <Text
              style={[
                shrineText(22, 'bold', 1, {
                  role: 'heading',
                  sample: block.title,
                  lang: language,
                }),
                styles.heroTitle,
                { textAlign: align },
              ]}
            >
              {block.title}
            </Text>
            {block.subtitle ? (
              <Text
                style={[
                  shrineText(14, 'semiBold', 1, {
                    role: 'body',
                    sample: block.subtitle,
                    lang: language,
                  }),
                  styles.heroSub,
                  { textAlign: align },
                ]}
              >
                {block.subtitle}
              </Text>
            ) : null}
          </View>
        </View>
      </AnimatedEntrance>
    );
  }

  if (block.type === 'columns') {
    const isCompactCardsOnly = block.columns.every((col) =>
      col.every((b) => b.type === 'image' || b.type === 'heading')
    );
    const sideBySide =
      screenWidth >= 640 || (isCompactCardsOnly && block.columns.length <= 2);

    return (
      <View
        style={[
          styles.columnsWrap,
          sideBySide ? styles.columnsRow : styles.columnsStack,
        ]}
      >
        {block.columns.map((colBlocks, cIdx) => {
          const weight = block.weights?.[cIdx] ?? 1;
          return (
            <View
              key={cIdx}
              style={sideBySide ? { flex: weight, minWidth: 0 } : undefined}
            >
              <RichBlockRenderer
                blocks={colBlocks}
                expandAllState={expandAllState}
                nested
              />
            </View>
          );
        })}
      </View>
    );
  }

  if (block.type === 'heading') {
    const size = block.level <= 2 ? 20 : 17;
    const align = block.align || 'left';
    return (
      <Text
        style={[
          shrineText(size, 'bold', fontScale, {
            role: 'heading',
            sample: block.text,
            lang: language,
          }),
          styles.heading,
          { color: palette.gold, textAlign: align },
        ]}
      >
        {block.text}
      </Text>
    );
  }

  if (block.type === 'paragraph') {
    const align = block.align || 'left';
    return (
      <View style={styles.paragraphWrap}>
        <Text
          selectable
          style={[
            shrineText(15, 'regular', fontScale, {
              role: 'body',
              sample: block.text,
              lang: language,
            }),
            { color: palette.ink, textAlign: align },
          ]}
        >
          {block.text}
        </Text>
        {block.links && block.links.length > 0 ? (
          <View
            style={[
              styles.linkRow,
              align === 'center' && { justifyContent: 'center' },
            ]}
          >
            {block.links.map((lnk, i) => (
              <Pressable
                key={`${lnk.url}-${i}`}
                onPress={() => openExternal(lnk.url)}
                style={[
                  styles.inlineLinkChip,
                  { backgroundColor: palette.goldSoft, borderColor: palette.border },
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={[
                    shrineText(13, 'semiBold', 1, {
                      role: 'label',
                      sample: lnk.label,
                      lang: language,
                    }),
                    { color: palette.gold, flexShrink: 1 },
                  ]}
                >
                  {lnk.label}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
    );
  }

  if (block.type === 'list') {
    const align = block.align || 'left';
    return (
      <View
        style={[
          styles.cardBox,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        {block.items.map((item, i) => (
          <View key={i} style={styles.listRow}>
            <Text
              style={[
                shrineText(14, 'bold', fontScale, {
                  role: 'label',
                  sample: '1.',
                }),
                { color: palette.gold, minWidth: 20 },
              ]}
            >
              {block.ordered ? `${i + 1}.` : '•'}
            </Text>
            <Text
              selectable
              style={[
                shrineText(15, 'regular', fontScale, {
                  role: 'body',
                  sample: item,
                  lang: language,
                }),
                { color: palette.ink, flex: 1, textAlign: align },
              ]}
            >
              {item}
            </Text>
          </View>
        ))}
      </View>
    );
  }

  if (block.type === 'accordion') {
    return (
      <AccordionCard
        title={block.title}
        align={block.align}
        items={block.items}
        defaultOpen={index <= 2}
        expandAllState={expandAllState}
        onZoomImage={onZoomImage}
      />
    );
  }

  if (block.type === 'callout') {
    return (
      <View
        style={[
          styles.calloutBox,
          {
            backgroundColor: palette.goldSoft,
            borderColor: palette.gold,
          },
        ]}
      >
        <Text
          style={[
            shrineText(16, 'bold', fontScale, {
              role: 'heading',
              sample: block.title || 'Notice',
              lang: language,
            }),
            { color: palette.gold, textAlign: 'center' },
          ]}
        >
          {block.title || (language === 'te' ? 'ప్రకటన' : 'Notice')}
        </Text>
        <Text
          selectable
          style={[
            shrineText(14, 'regular', fontScale, {
              role: 'body',
              sample: block.text,
              lang: language,
            }),
            { color: palette.ink, textAlign: 'center' },
          ]}
        >
          {block.text}
        </Text>
      </View>
    );
  }

  if (block.type === 'button') {
    return (
      <Pressable
        onPress={() => {
          triggerHaptic('selection');
          if (block.is_internal && block.target_id) {
            router.push(`/page/${block.target_id}`);
          } else {
            openExternal(block.url);
          }
        }}
        android_ripple={{ color: 'rgba(152,104,28,0.2)' }}
        style={[
          styles.ctaButton,
          {
            backgroundColor: palette.surface,
            borderColor: palette.gold,
            borderWidth: 1.5,
          },
        ]}
      >
        <Text
          style={[
            shrineText(15, 'bold', 1, {
              role: 'label',
              sample: block.label,
              lang: language,
            }),
            { color: palette.gold, textAlign: 'center' },
          ]}
        >
          {block.label}
        </Text>
      </Pressable>
    );
  }

  if (block.type === 'carousel') {
    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.carouselRow}
      >
        {block.images.map((item, idx) => {
          const src = resolveAsset(item.asset);
          if (!src) return null;
          return (
            <Pressable
              key={`${item.asset}-${idx}`}
              onPress={() => {
                triggerHaptic('light');
                onZoomImage(item.asset);
              }}
              style={[
                styles.carouselCard,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <Image
                source={src}
                style={styles.carouselImg}
                contentFit="cover"
              />
            </Pressable>
          );
        })}
      </ScrollView>
    );
  }

  if (block.type === 'image') {
    const src = resolveAsset(block.asset);
    if (!src) return null;
    const w = block.width || 800;
    const h = block.height || 500;
    const aspect = Math.max(0.55, Math.min(2.2, w / h));
    return (
      <Pressable
        onPress={() => {
          triggerHaptic('light');
          if (block.link_url) {
            openExternal(block.link_url);
          } else {
            onZoomImage(block.asset);
          }
        }}
        style={[
          styles.imageCard,
          nested && styles.nestedImageCard,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <Image
          source={src}
          style={[styles.contentImg, { aspectRatio: aspect }]}
          contentFit="contain"
        />
      </Pressable>
    );
  }

  if (block.type === 'embed') {
    return <EmbedCard block={block} onOpenExternal={openExternal} />;
  }

  return null;
}

function AccordionCard({
  title,
  align,
  items,
  defaultOpen,
  expandAllState,
  onZoomImage,
}: {
  title: string;
  align?: 'left' | 'center' | 'right' | 'justify';
  items: AccordionSubItem[];
  defaultOpen: boolean;
  expandAllState?: boolean | null;
  onZoomImage: (asset: string) => void;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const { fontScale, resolveAsset, isDark, language } = useShrine();
  const palette = getPalette(isDark);

  useEffect(() => {
    if (typeof expandAllState === 'boolean') {
      setOpen(expandAllState);
    }
  }, [expandAllState]);

  return (
    <Animated.View
      layout={LinearTransition.springify().damping(20)}
      style={[
        styles.accordionCard,
        {
          backgroundColor: palette.surface,
          borderColor: open ? palette.gold : palette.border,
        },
      ]}
    >
      <Pressable
        onPress={() => {
          triggerHaptic('light');
          setOpen((v) => !v);
        }}
        android_ripple={{ color: 'rgba(152,104,28,0.12)' }}
        style={styles.accordionHeader}
      >
        <Text
          style={[
            shrineText(17, 'bold', fontScale, {
              role: 'heading',
              sample: title,
              lang: language,
            }),
            {
              color: open ? palette.gold : palette.ink,
              flex: 1,
              textAlign: align || 'left',
            },
          ]}
        >
          {title}
        </Text>
        <Ionicons
          name={open ? 'chevron-up' : 'chevron-down'}
          size={20}
          color={open ? palette.gold : palette.inkMuted}
        />
      </Pressable>

      {open ? (
        <View style={[styles.accordionBody, { borderTopColor: palette.border }]}>
          {items.map((sub, idx) => {
            const subAlign = sub.align || 'left';
            if (sub.type === 'subheading' && sub.text) {
              return (
                <Text
                  key={idx}
                  selectable
                  style={[
                    shrineText(15, 'semiBold', fontScale, {
                      role: 'heading',
                      sample: sub.text,
                      lang: language,
                    }),
                    {
                      color: palette.gold,
                      marginTop: idx > 0 ? 6 : 0,
                      textAlign: subAlign,
                    },
                  ]}
                >
                  {sub.text}
                </Text>
              );
            }
            if (sub.type === 'paragraph' && sub.text) {
              return (
                <Text
                  key={idx}
                  selectable
                  style={[
                    shrineText(15, 'regular', fontScale, {
                      role: 'body',
                      sample: sub.text,
                      lang: language,
                    }),
                    { color: palette.ink, textAlign: subAlign },
                  ]}
                >
                  {sub.text}
                </Text>
              );
            }
            if (sub.type === 'list' && sub.items) {
              return (
                <View key={idx} style={styles.subList}>
                  {sub.items.map((li, j) => (
                    <View key={j} style={styles.listRow}>
                      <Text
                        style={[
                          shrineText(14, 'bold', fontScale, {
                            role: 'label',
                            sample: '1.',
                          }),
                          { color: palette.gold },
                        ]}
                      >
                        {sub.ordered ? `${j + 1}.` : '•'}
                      </Text>
                      <Text
                        selectable
                        style={[
                          shrineText(15, 'regular', fontScale, {
                            role: 'body',
                            sample: li,
                            lang: language,
                          }),
                          { color: palette.ink, flex: 1, textAlign: subAlign },
                        ]}
                      >
                        {li}
                      </Text>
                    </View>
                  ))}
                </View>
              );
            }
            if (sub.type === 'image' && sub.asset) {
              const src = resolveAsset(sub.asset);
              if (!src) return null;
              const aspect =
                sub.width && sub.height ? sub.width / sub.height : 1.5;
              return (
                <Pressable
                  key={idx}
                  onPress={() => onZoomImage(sub.asset!)}
                  style={styles.subImageWrap}
                >
                  <Image
                    source={src}
                    style={[styles.contentImg, { aspectRatio: aspect }]}
                    contentFit="contain"
                  />
                </Pressable>
              );
            }
            return null;
          })}
        </View>
      ) : null}
    </Animated.View>
  );
}

function EmbedCard({
  block,
  onOpenExternal,
}: {
  block: Extract<ContentBlock, { type: 'embed' }>;
  onOpenExternal: (url: string) => void;
}) {
  const { language, isDark } = useShrine();
  const palette = getPalette(isDark);
  const [playing, setPlaying] = useState(false);

  if (block.kind === 'youtube' && block.video_id) {
    const thumb = `https://img.youtube.com/vi/${block.video_id}/hqdefault.jpg`;
    const embedSrc = `https://www.youtube.com/embed/${block.video_id}?autoplay=1&playsinline=1&rel=0`;

    return (
      <View
        style={[
          styles.embedCard,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        {playing ? (
          <View style={styles.ytPlayerWrap}>
            {Platform.OS === 'web' ? (
              <iframe
                src={embedSrc}
                title={block.title || 'YouTube Video'}
                style={{
                  width: '100%',
                  height: '100%',
                  border: 'none',
                }}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                allowFullScreen
              />
            ) : (
              <WebView
                source={{ uri: embedSrc }}
                style={styles.ytWebView}
                allowsFullscreenVideo
                allowsInlineMediaPlayback
                mediaPlaybackRequiresUserAction={false}
                javaScriptEnabled
                domStorageEnabled
              />
            )}
          </View>
        ) : (
          <Pressable
            onPress={() => {
              triggerHaptic('selection');
              setPlaying(true);
            }}
            style={styles.ytThumbWrap}
            accessibilityRole="button"
            accessibilityLabel={`Play ${block.title || 'YouTube video'}`}
          >
            <Image
              source={{ uri: thumb }}
              style={styles.ytThumb}
              contentFit="cover"
            />
            <View style={styles.ytPlayBadge}>
              <Ionicons name="play" size={26} color="#FFFFFF" />
            </View>
          </Pressable>
        )}

        <View style={styles.embedFooter}>
          <Text
            numberOfLines={2}
            style={[
              shrineText(14, 'semiBold', 1, {
                role: 'body',
                sample: block.title || 'YouTube',
                lang: language,
              }),
              { color: palette.ink, flex: 1 },
            ]}
          >
            {block.title ||
              (language === 'te' ? 'యూట్యూబ్ వీడియో' : 'YouTube Video')}
          </Text>
          <Pressable
            onPress={() => onOpenExternal(block.url)}
            hitSlop={8}
            accessibilityLabel="Open in YouTube"
          >
            <Text
              style={[
                shrineText(12, 'bold', 1, { role: 'label', sample: 'YouTube' }),
                { color: palette.gold },
              ]}
            >
              YouTube ↗
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }

  if (block.kind === 'link' || block.url.includes('atari-embeds.googleusercontent.com') || block.url.includes('gstatic.com/atari/embeds')) {
    return null;
  }

  if (block.kind === 'map') {
    const lat = block.lat ?? 16.29195;
    const lng = block.lng ?? 80.439725;
    const mapEmbedUrl = `https://maps.google.com/maps?q=${lat},${lng}&z=16&output=embed`;
    return (
      <View
        style={[
          styles.embedCard,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <View style={styles.mapEmbedWrap}>
          {Platform.OS === 'web' ? (
            <iframe
              src={mapEmbedUrl}
              title={block.title || 'St. Anthony Shrine Map'}
              style={{
                width: '100%',
                height: '100%',
                border: 'none',
              }}
              loading="lazy"
            />
          ) : (
            <WebView
              source={{ uri: mapEmbedUrl }}
              style={styles.formWebView}
              javaScriptEnabled
              domStorageEnabled
            />
          )}
        </View>
        <View style={styles.embedFooter}>
          <Text
            style={[
              shrineText(14, 'semiBold', 1, {
                role: 'heading',
                sample: block.title || 'Shrine Location',
                lang: language,
              }),
              { color: palette.ink, flex: 1 },
            ]}
          >
            Nagarjuna Sagar Rd, Nagarampalem, Guntur
          </Text>
          <Pressable onPress={() => onOpenExternal(block.url)} hitSlop={8}>
            <Text
              style={[
                shrineText(12, 'bold', 1, { role: 'label', sample: 'Maps ↗' }),
                { color: palette.gold },
              ]}
            >
              Maps ↗
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }

  if (block.kind === 'form') {
    const formUrl =
      block.embed_url ||
      (block.url.includes('forms.gle/DBKMRye9UtoVn6CM9')
        ? 'https://docs.google.com/forms/d/e/1FAIpQLSdGtpz0VgFFUz6qdh_7EnQZ2ZH43ubMukBg3gl1676oQ2UMVg/viewform?embedded=true'
        : block.url.includes('docs.google.com/forms')
          ? `${block.url.split('?')[0]}?embedded=true`
          : block.url);

    return (
      <View
        style={[
          styles.embedCard,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <View style={styles.formEmbedWrap}>
          {Platform.OS === 'web' ? (
            <iframe
              src={formUrl}
              title={block.title || 'Shrine Feedback Form'}
              style={{
                width: '100%',
                height: '100%',
                border: 'none',
                backgroundColor: '#FFFFFF',
              }}
            />
          ) : (
            <WebView
              source={{ uri: formUrl }}
              style={styles.formWebView}
              javaScriptEnabled
              domStorageEnabled
              nestedScrollEnabled
            />
          )}
        </View>
        <View style={styles.embedFooter}>
          <Text
            style={[
              shrineText(14, 'semiBold', 1, {
                role: 'heading',
                sample: block.title || 'Shrine Feedback Form',
                lang: language,
              }),
              { color: palette.ink, flex: 1 },
            ]}
          >
            {block.title ||
              (language === 'te' ? 'అభిప్రాయ పత్రం' : 'Shrine Feedback Form')}
          </Text>
          <Pressable
            onPress={() => onOpenExternal(block.url)}
            hitSlop={8}
            accessibilityLabel="Open form in browser"
          >
            <Text
              style={[
                shrineText(12, 'bold', 1, { role: 'label', sample: 'Open ↗' }),
                { color: palette.gold },
              ]}
            >
              {language === 'te' ? 'బ్రౌజర్‌లో తెరవండి ↗' : 'Open ↗'}
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <Pressable
      onPress={() => onOpenExternal(block.url)}
      android_ripple={{ color: 'rgba(152,104,28,0.12)' }}
      style={[
        styles.embedActionCard,
        { backgroundColor: palette.surfaceTonal, borderColor: palette.border },
      ]}
    >
      <View style={{ flex: 1 }}>
        <Text
          style={[
            shrineText(15, 'bold', 1, {
              role: 'heading',
              sample: block.title || 'Open Resource',
              lang: language,
            }),
            { color: palette.ink },
          ]}
        >
          {block.title || 'Open Resource'}
        </Text>
        <Text
          numberOfLines={1}
          style={[
            shrineText(12, 'regular', 1, { role: 'body', lang: language }),
            { color: palette.inkMuted },
          ]}
        >
          {block.kind === 'vatican_news'
            ? language === 'te'
              ? 'వాటికన్ న్యూస్ చదవండి'
              : 'Read latest Vatican News'
            : block.kind === 'daily_readings'
              ? language === 'te'
                ? 'నేటి దైవ వాక్య పఠనాలు చూడండి'
                : "Read today's Catholic Mass readings"
              : language === 'te'
                ? 'వివరాలు చూడండి'
                : 'Open resource'}
        </Text>
      </View>
      <Text
        style={[
          shrineText(13, 'bold', 1, { role: 'label', sample: 'Open' }),
          { color: palette.gold },
        ]}
      >
        ↗
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 14,
  },
  columnsWrap: {
    gap: 14,
  },
  columnsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  columnsStack: {
    flexDirection: 'column',
  },
  heroCard: {
    borderRadius: 24,
    overflow: 'hidden',
    height: 200,
    justifyContent: 'center',
    backgroundColor: '#000000',
  },
  heroImg: {
    ...StyleSheet.absoluteFill,
  },
  heroScrim: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.56)',
  },
  heroContent: {
    padding: 18,
    gap: 4,
    alignItems: 'center',
  },
  heroTitle: {
    color: '#FFFFFF',
    lineHeight: 34,
  },
  heroSub: {
    color: '#E5DCC9',
  },
  heading: {
    marginTop: 6,
  },
  paragraphWrap: {
    gap: 8,
  },
  linkRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  inlineLinkChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    maxWidth: '100%',
  },
  cardBox: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  subList: {
    gap: 8,
  },
  accordionCard: {
    borderRadius: 22,
    borderWidth: 1,
    overflow: 'hidden',
    ...(Platform.OS === 'android' ? { elevation: 2 } : null),
  },
  accordionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  accordionBody: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  calloutBox: {
    borderRadius: 20,
    borderWidth: 1.5,
    padding: 16,
    gap: 8,
  },
  ctaButton: {
    borderRadius: 999,
    paddingVertical: 12,
    paddingHorizontal: 20,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  carouselRow: {
    gap: 12,
    paddingVertical: 4,
  },
  carouselCard: {
    width: 270,
    height: 200,
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
  },
  carouselImg: {
    width: '100%',
    height: '100%',
  },
  imageCard: {
    width: '100%',
    borderRadius: 22,
    borderWidth: 1,
    overflow: 'hidden',
  },
  nestedImageCard: {
    borderRadius: 16,
  },
  contentImg: {
    width: '100%',
    minHeight: 160,
    maxHeight: 540,
  },
  subImageWrap: {
    width: '100%',
    borderRadius: 16,
    overflow: 'hidden',
    marginTop: 4,
  },
  socialRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 4,
  },
  socialChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  socialImgBox: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#000000',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
  },
  socialImg: {
    width: 18,
    height: 18,
  },
  embedCard: {
    borderRadius: 22,
    borderWidth: 1,
    overflow: 'hidden',
  },
  ytThumbWrap: {
    position: 'relative',
    width: '100%',
    aspectRatio: 16 / 9,
    backgroundColor: '#000000',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ytPlayerWrap: {
    width: '100%',
    aspectRatio: 16 / 9,
    backgroundColor: '#000000',
  },
  ytWebView: {
    flex: 1,
    backgroundColor: '#000000',
  },
  formEmbedWrap: {
    width: '100%',
    height: 760,
    backgroundColor: '#FFFFFF',
  },
  mapEmbedWrap: {
    width: '100%',
    height: 280,
    backgroundColor: '#F2F2F2',
  },
  formWebView: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  ytThumb: {
    ...StyleSheet.absoluteFill,
  },
  ytPlayBadge: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(152, 0, 0, 0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  embedFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    gap: 10,
  },
  embedActionCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.92)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalClose: {
    position: 'absolute',
    top: 48,
    right: 20,
    zIndex: 10,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalImg: {
    width: '100%',
    height: '80%',
  },
});
