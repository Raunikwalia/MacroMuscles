import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

// Short "not medical advice" note shown on diet and workout plan screens
export default function HealthDisclaimer({ color = '#888', style }) {
  return (
    <View style={[styles.row, style]}>
      <Ionicons name="medkit-outline" size={14} color={color} style={{ marginTop: 2 }} />
      <Text style={[styles.text, { color }]}>
        For general information only, not medical advice. Check with a doctor or registered dietitian before
        starting a new diet or exercise program, especially if you have a health condition.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', paddingVertical: 12 },
  text: { fontSize: 12, lineHeight: 17, marginLeft: 6, flex: 1 },
});
