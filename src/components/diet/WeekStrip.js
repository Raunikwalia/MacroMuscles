import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { STATUS_COLORS, calorieStatus, weekdayLetter } from '../../utils/nutrition';

// Seven day circles: each ring fills with that day's share of the calorie target.
// Tap a day to view or log for it.
export default function WeekStrip({ days, selectedDate, today, onSelect, colors }) {
  const size = 38;
  const stroke = 3;
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;

  return (
    <View style={styles.row}>
      {days.map((day) => {
        const future = day.date > today;
        const selected = day.date === selectedDate;
        const status = calorieStatus(day.calories, day.target);
        const color = STATUS_COLORS[status];
        const ratio = day.target ? Math.min(day.calories / day.target, 1) : 0;
        const pct = day.target ? Math.round((day.calories / day.target) * 100) : 0;
        return (
          <TouchableOpacity
            key={day.date}
            style={styles.day}
            disabled={future}
            onPress={() => onSelect(day.date)}
            accessibilityRole="button"
            accessibilityLabel={`${day.date}, ${pct}% of target`}
          >
            <Text style={[styles.letter, { color: selected ? colors.text : colors.textTertiary }]}>
              {weekdayLetter(day.date)}
            </Text>
            <View style={{ width: size, height: size, opacity: future ? 0.35 : 1 }}>
              <Svg width={size} height={size}>
                <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.surfaceTertiary} strokeWidth={stroke} fill={selected ? color : 'none'} />
                {ratio > 0 && !selected && (
                  <Circle
                    cx={size / 2}
                    cy={size / 2}
                    r={r}
                    stroke={color}
                    strokeWidth={stroke}
                    fill="none"
                    strokeLinecap="round"
                    strokeDasharray={`${circumference * ratio} ${circumference}`}
                    transform={`rotate(-90 ${size / 2} ${size / 2})`}
                  />
                )}
              </Svg>
              <View style={styles.inner}>
                <Text style={[styles.pct, { color: selected ? '#fff' : pct ? colors.text : colors.textTertiary }]}>
                  {pct ? Math.min(pct, 999) : '–'}
                </Text>
              </View>
            </View>
            {day.date === today && <View style={[styles.todayDot, { backgroundColor: colors.primary }]} />}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  day: { alignItems: 'center', flex: 1 },
  letter: { fontSize: 12, fontWeight: '700', marginBottom: 6 },
  inner: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  pct: { fontSize: 11, fontWeight: '700' },
  todayDot: { width: 4, height: 4, borderRadius: 2, marginTop: 5 },
});
