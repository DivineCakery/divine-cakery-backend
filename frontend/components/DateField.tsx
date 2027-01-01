import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';

const toYMD = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const fromYMD = (v: string) => {
  const [y, m, d] = v.split('-').map(Number);
  return y && m && d ? new Date(y, m - 1, d) : new Date();
};

type Props = { value: string; onChange: (v: string) => void; testID?: string };

export const DateField = ({ value, onChange, testID }: Props) => {
  const [open, setOpen] = useState(false);

  if (Platform.OS === 'web') {
    return React.createElement('input', {
      type: 'date',
      value,
      'data-testid': testID,
      onChange: (e: any) => onChange(e.target.value),
      style: { padding: 12, fontSize: 16, borderRadius: 8, border: '1px solid #ddd', backgroundColor: '#f5f5f5', marginBottom: 15, width: '100%', boxSizing: 'border-box' },
    });
  }

  return (
    <View>
      <TouchableOpacity style={styles.field} onPress={() => setOpen(true)} testID={testID}>
        <Text style={[styles.text, !value && styles.placeholder]}>{value || 'Select date'}</Text>
        <Ionicons name="calendar" size={20} color="#8B4513" />
      </TouchableOpacity>
      {open && (
        <DateTimePicker
          value={value ? fromYMD(value) : new Date()}
          mode="date"
          display="default"
          onChange={(event: any, date?: Date) => {
            setOpen(false);
            if (event.type === 'set' && date) onChange(toYMD(date));
          }}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  field: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#f5f5f5', borderWidth: 1, borderColor: '#ddd', borderRadius: 8, padding: 12, marginBottom: 15 },
  text: { fontSize: 16, color: '#333' },
  placeholder: { color: '#999' },
});
