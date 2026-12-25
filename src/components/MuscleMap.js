import React, { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { G, Path, Ellipse } from 'react-native-svg';
import { useTheme } from '../theme/ThemeContext';
import {
  VIEW_W, VIEW_H, HEAD, SILHOUETTE, MUSCLES, DETAIL_LINES, MUSCLE_LABELS,
} from './muscleMapPaths';
import { recoveryLevel, describeDays, RECOVERY_LEVELS } from '../utils/muscleRecovery';

const MIRROR = `translate(${VIEW_W}, 0) scale(-1, 1)`;

const paletteFor = (isDarkMode) => (isDarkMode
  ? { body: '#24272f', rested: '#454b58', outline: '#0b0c10', highlight: '#ffffff' }
  : { body: '#d9dce3', rested: '#b4bac6', outline: '#f4f5f8', highlight: '#111111' });

function Figure({ side, fillFor, selected, onSelect, palette }) {
  const muscleShapes = Object.entries(MUSCLES).flatMap(([group, views]) =>
    (views[side] || []).map((d, i) => {
      const isSelected = selected === group;
      return (
        <Path
          key={`${group}-${i}`}
          d={d}
          fill={fillFor(group)}
          stroke={isSelected ? palette.highlight : palette.outline}
          strokeWidth={isSelected ? 2.4 : 1.2}
          strokeLinejoin="round"
          onPress={onSelect ? () => onSelect(group) : undefined}
        />
      );
    })
  );
  const details = DETAIL_LINES[side].map((d, i) => (
    <Path
      key={`line-${i}`}
      d={d}
      fill="none"
      stroke={palette.outline}
      strokeOpacity={0.55}
      strokeWidth={1}
      strokeLinecap="round"
    />
  ));
  const half = (
    <>
      <Path d={SILHOUETTE} fill={palette.body} />
      {muscleShapes}
      {details}
    </>
  );

  return (
    <Svg width="100%" height="100%" viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}>
      <Ellipse cx={HEAD.cx} cy={HEAD.cy} rx={HEAD.rx} ry={HEAD.ry} fill={palette.body} />
      <G>{half}</G>
      <G transform={MIRROR}>{half}</G>
    </Svg>
  );
}

/**
 * Front and back body diagram coloured by recovery.
 * recovery: { muscleGroup: daysSinceTrained } from computeRecovery().
 * recoveryDays: how many days until a muscle counts as recovered (2, 3 or 4).
 */
export default function MuscleMap({ recovery = {}, recoveryDays = 3 }) {
  const { colors, isDarkMode } = useTheme();
  const [selected, setSelected] = useState(null);

  const palette = paletteFor(isDarkMode);
  const fillFor = (group) => {
    const level = recoveryLevel(recovery[group], recoveryDays);
    return level ? level.color : palette.rested;
  };

  const toggle = (group) => setSelected((cur) => (cur === group ? null : group));
  const selectedLevel = selected ? recoveryLevel(recovery[selected], recoveryDays) : null;
  const selectedDays = selected ? recovery[selected] : undefined;

  let selectedText = 'Tap a muscle to see its status';
  if (selected) {
    const name = MUSCLE_LABELS[selected];
    if (selectedLevel) selectedText = `${name}: ${selectedLevel.label} (${describeDays(selectedDays)})`;
    else if (selectedDays !== undefined) selectedText = `${name}: Ready to train (${describeDays(selectedDays)})`;
    else selectedText = `${name}: Ready to train`;
  }

  // Plain-text summary: useful at a glance and read out by VoiceOver.
  const groups = Object.keys(MUSCLE_LABELS);
  const recovering = groups.filter((g) => recoveryLevel(recovery[g], recoveryDays));
  const ready = groups.filter((g) => !recoveryLevel(recovery[g], recoveryDays));
  const names = (list) => list.map((g) => MUSCLE_LABELS[g]).join(', ');
  let summary;
  if (!recovering.length) summary = 'Everything is recovered. Train anything today!';
  else if (!ready.length) summary = 'All muscle groups are still recovering. Consider a rest day.';
  else summary = `Ready to train: ${names(ready)}`;
  const a11ySummary = recovering.length
    ? `Recovering: ${names(recovering)}. ${ready.length ? `Ready: ${names(ready)}.` : ''}`
    : 'All muscles recovered.';

  return (
    <View>
      <View style={styles.figures} accessible accessibilityLabel={`Muscle recovery map. ${a11ySummary}`}>
        {['front', 'back'].map((side) => (
          <View key={side} style={styles.figureCol}>
            <View style={styles.figureBox}>
              <Figure
                side={side}
                fillFor={fillFor}
                selected={selected}
                onSelect={toggle}
                palette={palette}
              />
            </View>
            <Text style={[styles.sideLabel, { color: colors.textSecondary }]}>
              {side === 'front' ? 'Front' : 'Back'}
            </Text>
          </View>
        ))}
      </View>

      <Text style={[styles.selectedText, { color: selectedLevel ? selectedLevel.color : colors.text }]}>
        {selectedText}
      </Text>

      <Text style={[styles.summary, { color: colors.textSecondary }]}>{summary}</Text>

      <View style={styles.legend}>
        {RECOVERY_LEVELS.map((lvl) => (
          <View key={lvl.key} style={styles.legendItem}>
            <View style={[styles.swatch, { backgroundColor: lvl.color }]} />
            <Text style={[styles.legendText, { color: colors.textSecondary }]}>{lvl.label}</Text>
          </View>
        ))}
        <View style={styles.legendItem}>
          <View style={[styles.swatch, { backgroundColor: palette.rested }]} />
          <Text style={[styles.legendText, { color: colors.textSecondary }]}>Ready</Text>
        </View>
      </View>

      <Text style={[styles.note, { color: colors.textTertiary }]}>
        An estimate based on when you last trained each muscle, not a medical assessment. Listen to your body.
      </Text>
    </View>
  );
}

/**
 * Small front/back figures with the given muscle groups filled in `color`.
 * Used to show what a workout or exercise trains. Not interactive.
 */
export function MuscleHighlight({ groups = [], color = '#E53935', height = 150, showLabels = true }) {
  const { colors, isDarkMode } = useTheme();
  const palette = paletteFor(isDarkMode);
  const active = new Set(groups);
  const fillFor = (group) => (active.has(group) ? color : palette.rested);
  const names = groups.map((g) => MUSCLE_LABELS[g]).filter(Boolean).join(', ');

  return (
    <View
      style={[styles.figures, { height }]}
      accessible
      accessibilityLabel={names ? `Muscles worked: ${names}` : 'No specific muscles'}
    >
      {['front', 'back'].map((side) => (
        <View key={side} style={styles.figureCol}>
          <View style={{ flex: 1, aspectRatio: VIEW_W / VIEW_H }}>
            <Figure side={side} fillFor={fillFor} palette={palette} />
          </View>
          {showLabels && (
            <Text style={[styles.sideLabel, { color: colors.textTertiary }]}>
              {side === 'front' ? 'Front' : 'Back'}
            </Text>
          )}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  figures: { flexDirection: 'row', justifyContent: 'space-around' },
  figureCol: { flex: 1, alignItems: 'center' },
  figureBox: { width: '92%', aspectRatio: VIEW_W / VIEW_H },
  sideLabel: { marginTop: 4, fontSize: 12, fontWeight: '600', letterSpacing: 0.5 },
  selectedText: { textAlign: 'center', marginTop: 10, fontSize: 14, fontWeight: '600' },
  summary: { textAlign: 'center', marginTop: 6, fontSize: 13, lineHeight: 18, paddingHorizontal: 8 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginTop: 10 },
  legendItem: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 7, marginVertical: 3 },
  swatch: { width: 12, height: 12, borderRadius: 3, marginRight: 5 },
  legendText: { fontSize: 12 },
  note: { textAlign: 'center', fontSize: 11, marginTop: 8, paddingHorizontal: 12, lineHeight: 15 },
});
