import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Path, Circle, Defs, LinearGradient, Stop } from 'react-native-svg';
import { STATUS_COLORS, STATUS_LABELS, calorieStatus, formatNumber } from '../../utils/nutrition';

// Half-circle gauge: calories eaten against the daily target
export default function CalorieGauge({ consumed, target, colors, size = 260 }) {
  const stroke = 16;
  const radius = (size - stroke) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const height = size / 2 + stroke;
  const arcLength = Math.PI * radius;
  const progress = target ? Math.min(consumed / target, 1) : 0;
  const status = calorieStatus(consumed, target);
  const statusColor = STATUS_COLORS[status];

  // Knob position along the arc (left end = 0%, right end = 100%)
  const angle = Math.PI * (1 - progress);
  const knobX = cx + radius * Math.cos(angle);
  const knobY = cy - radius * Math.sin(angle);
  const arc = `M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`;
  const left = Math.max(0, Math.round(target - consumed));

  return (
    <View style={{ alignItems: 'center' }}>
      <View style={{ width: size, height }}>
      <Svg width={size} height={height}>
        <Defs>
          <LinearGradient id="gaugeGradient" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#f6b93b" />
            <Stop offset="0.7" stopColor="#44bd32" />
            <Stop offset="1" stopColor={status === 'over' ? '#E53935' : '#44bd32'} />
          </LinearGradient>
        </Defs>
        <Path d={arc} stroke={colors.surfaceTertiary} strokeWidth={stroke} fill="none" strokeLinecap="round" />
        {progress > 0 && (
          <Path
            d={arc}
            stroke="url(#gaugeGradient)"
            strokeWidth={stroke}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${arcLength * progress} ${arcLength}`}
          />
        )}
        {progress > 0 && (
          <>
            <Circle cx={knobX} cy={knobY} r={stroke / 2 + 5} fill={colors.surface} />
            <Circle cx={knobX} cy={knobY} r={stroke / 2 + 1} fill="none" stroke={statusColor} strokeWidth={4} />
          </>
        )}
      </Svg>
      {/* Text sits inside the arc, anchored to its bottom so it never spills below */}
      <View style={[styles.center, { left: stroke * 2, right: stroke * 2, bottom: stroke / 2 }]}>
        <Text style={[styles.status, { color: statusColor }]}>{STATUS_LABELS[status]}</Text>
        <Text style={[styles.value, { color: colors.text }]}>{formatNumber(consumed)}</Text>
        <Text style={[styles.caption, { color: colors.textSecondary }]}>of {formatNumber(target)} kcal</Text>
      </View>
      </View>
      <Text style={[styles.left, { color: colors.textSecondary }]}>
        {consumed > target
          ? `${formatNumber(consumed - target)} kcal over`
          : `${formatNumber(left)} kcal left`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { position: 'absolute', alignItems: 'center' },
  status: { fontSize: 14, lineHeight: 18, fontWeight: '700', letterSpacing: 0.3 },
  value: { fontSize: 48, lineHeight: 54, fontWeight: '800', letterSpacing: -1, includeFontPadding: false },
  caption: { fontSize: 13, lineHeight: 17 },
  left: { fontSize: 14, lineHeight: 18, fontWeight: '700', marginTop: 12 },
});
