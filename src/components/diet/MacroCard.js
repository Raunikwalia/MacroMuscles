import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { STATUS_COLORS, macroStatus } from '../../utils/nutrition';

const STATUS_TEXT = { none: '—', under: 'Low', good: 'Good', over: 'High' };

// Ring that fills with intake / target
export function ProgressRing({ ratio, color, track, size = 44, stroke = 5, children }) {
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        {ratio > 0 && (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={color}
            strokeWidth={stroke}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${circumference * Math.min(ratio, 1)} ${circumference}`}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
      </Svg>
      {children ? <View style={[StyleSheet.absoluteFillObject, styles.ringInner]}>{children}</View> : null}
    </View>
  );
}

// One macro: title + status chip, intake vs target, and a ring
export default function MacroCard({ macroKey, label, intake, target, color, colors }) {
  const status = macroStatus(macroKey, intake, target);
  const ratio = target ? intake / target : 0;
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={styles.header}>
        <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
        <View style={[styles.dot, { backgroundColor: STATUS_COLORS[status] }]} />
      </View>
      <View style={styles.body}>
        <View>
          <Text style={[styles.intake, { color: colors.text }]}>
            {Math.round(intake)}
            <Text style={[styles.unit, { color: colors.textSecondary }]}>g</Text>
          </Text>
          <Text style={[styles.target, { color: colors.textSecondary }]}>of {target}g</Text>
        </View>
        <ProgressRing ratio={ratio} color={color} track={colors.surfaceTertiary} size={40} stroke={5} />
      </View>
      <Text style={[styles.status, { color: STATUS_COLORS[status] }]}>{STATUS_TEXT[status]}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, padding: 12 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  label: { fontSize: 13, fontWeight: '700' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  body: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  intake: { fontSize: 22, fontWeight: '800' },
  unit: { fontSize: 13, fontWeight: '600' },
  target: { fontSize: 11, marginTop: 1 },
  status: { fontSize: 11, fontWeight: '700', marginTop: 8 },
  ringInner: { alignItems: 'center', justifyContent: 'center' },
});
