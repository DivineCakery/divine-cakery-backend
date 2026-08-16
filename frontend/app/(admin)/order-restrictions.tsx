import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, FlatList, Modal,
  ActivityIndicator, ScrollView, TextInput, Platform, Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Picker } from '@react-native-picker/picker';
import apiService from '../../services/api';
import { showAlert } from '../../utils/alerts';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function OrderRestrictionsScreen() {
  const router = useRouter();
  const [restrictions, setRestrictions] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [saving, setSaving] = useState(false);

  // Form state
  const [selectedProductId, setSelectedProductId] = useState('');
  const [unavailableDays, setUnavailableDays] = useState<number[]>([]);
  const [maxQty, setMaxQty] = useState('');

  useEffect(() => { fetchData(); }, []);

  const fetchData = async () => {
    try {
      const [restData, prodData] = await Promise.all([
        apiService.getProductRestrictions(),
        apiService.getProducts(undefined, true, true),
      ]);
      setRestrictions(restData);
      setProducts(prodData);
    } catch (e) {
      showAlert('Error', 'Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  const toggleDay = (day: number) => {
    setUnavailableDays(prev =>
      prev.includes(day) ? prev.filter(d => d !== day) : [...prev, day]
    );
  };

  const openAddModal = () => {
    setEditing(null);
    setSelectedProductId('');
    setUnavailableDays([]);
    setMaxQty('');
    setModalVisible(true);
  };

  const openEditModal = (restriction: any) => {
    setEditing(restriction);
    setSelectedProductId(restriction.product_id);
    setUnavailableDays(restriction.unavailable_days || []);
    setMaxQty(restriction.max_daily_quantity ? String(restriction.max_daily_quantity) : '');
    setModalVisible(true);
  };

  const handleSave = async () => {
    if (!editing && !selectedProductId) {
      showAlert('Error', 'Please select a product');
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await apiService.updateProductRestriction(editing.id, {
          unavailable_days: unavailableDays,
          max_daily_quantity: maxQty ? parseInt(maxQty) : 0,
        });
        showAlert('Success', 'Restriction updated');
      } else {
        await apiService.createProductRestriction({
          product_id: selectedProductId,
          unavailable_days: unavailableDays,
          max_daily_quantity: maxQty ? parseInt(maxQty) : 0,
        });
        showAlert('Success', 'Restriction created');
      }
      setModalVisible(false);
      fetchData();
    } catch (e: any) {
      showAlert('Error', e?.response?.data?.detail || 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (restriction: any) => {
    const doDelete = async () => {
      try {
        await apiService.deleteProductRestriction(restriction.id);
        showAlert('Deleted', `Restriction for ${restriction.product_name} removed`);
        fetchData();
      } catch (e) {
        showAlert('Error', 'Failed to delete');
      }
    };
    if (Platform.OS === 'web') {
      if (window.confirm(`Delete restriction for ${restriction.product_name}?`)) doDelete();
    } else {
      Alert.alert('Delete', `Delete restriction for ${restriction.product_name}?`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: doDelete },
      ]);
    }
  };

  // Products not yet restricted
  const restrictedProductIds = new Set(restrictions.map(r => r.product_id));
  const availableProducts = products.filter(p => !restrictedProductIds.has(p.id));

  if (loading) {
    return <View style={s.center}><ActivityIndicator size="large" color="#8B4513" /></View>;
  }

  return (
    <View style={s.container}>
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
          <Ionicons name="arrow-back" size={24} color="#333" />
        </TouchableOpacity>
        <Text style={s.title}>Order Restrictions</Text>
        <TouchableOpacity onPress={openAddModal} style={s.addBtn}>
          <Ionicons name="add-circle" size={28} color="#8B4513" />
        </TouchableOpacity>
      </View>

      <FlatList
        data={restrictions}
        keyExtractor={item => item.id}
        contentContainerStyle={s.list}
        ListEmptyComponent={
          <View style={s.empty}>
            <Ionicons name="shield-checkmark-outline" size={48} color="#ccc" />
            <Text style={s.emptyText}>No restrictions set</Text>
            <Text style={s.emptySubtext}>Tap + to add product restrictions</Text>
          </View>
        }
        renderItem={({ item }) => (
          <View style={s.card}>
            <View style={s.cardTop}>
              <Text style={s.productName}>{item.product_name}</Text>
              <View style={s.cardActions}>
                <TouchableOpacity onPress={() => openEditModal(item)} style={s.editBtn}>
                  <Ionicons name="create-outline" size={20} color="#8B4513" />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => handleDelete(item)} style={s.deleteBtn}>
                  <Ionicons name="trash-outline" size={20} color="#f44336" />
                </TouchableOpacity>
              </View>
            </View>

            {item.unavailable_days?.length > 0 && (
              <View style={s.restriction}>
                <Ionicons name="calendar-outline" size={16} color="#e65100" />
                <Text style={s.restrictionText}>
                  Not available on: {item.unavailable_days.map((d: number) => DAY_NAMES[d]).join(', ')}
                </Text>
              </View>
            )}

            {item.max_daily_quantity > 0 && (
              <View style={s.restriction}>
                <Ionicons name="speedometer-outline" size={16} color="#1565c0" />
                <Text style={s.restrictionText}>
                  Max daily: {item.max_daily_quantity} pieces
                </Text>
              </View>
            )}

            {(!item.unavailable_days?.length && !item.max_daily_quantity) && (
              <Text style={s.noRestriction}>No active restrictions</Text>
            )}
          </View>
        )}
      />

      {/* Add/Edit Modal */}
      <Modal visible={modalVisible} transparent animationType="slide">
        <View style={s.modalOverlay}>
          <View style={s.modalContent}>
            <View style={s.modalHeader}>
              <Text style={s.modalTitle}>{editing ? 'Edit Restriction' : 'Add Restriction'}</Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Ionicons name="close" size={24} color="#666" />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              {/* Product Selector (only for new) */}
              {!editing && (
                <>
                  <Text style={s.label}>Select Product</Text>
                  <View style={s.pickerWrap}>
                    <Picker
                      selectedValue={selectedProductId}
                      onValueChange={setSelectedProductId}
                      style={{ height: 50, color: '#333' }}
                    >
                      <Picker.Item label="-- Choose a product --" value="" />
                      {availableProducts
                        .sort((a: any, b: any) => a.name.localeCompare(b.name))
                        .map((p: any) => (
                          <Picker.Item key={p.id} label={p.name} value={p.id} />
                        ))}
                    </Picker>
                  </View>
                </>
              )}
              {editing && (
                <Text style={s.editProductName}>{editing.product_name}</Text>
              )}

              {/* Unavailable Days */}
              <Text style={s.label}>Unavailable Days (delivery day)</Text>
              <Text style={s.hint}>Select days when this product cannot be delivered</Text>
              <View style={s.daysGrid}>
                {DAY_NAMES.map((name, idx) => (
                  <TouchableOpacity
                    key={idx}
                    style={[s.dayChip, unavailableDays.includes(idx) && s.dayChipActive]}
                    onPress={() => toggleDay(idx)}
                  >
                    <Text style={[s.dayChipText, unavailableDays.includes(idx) && s.dayChipTextActive]}>
                      {name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Max Daily Quantity */}
              <Text style={[s.label, { marginTop: 16 }]}>Max Daily Quantity (0 = no limit)</Text>
              <Text style={s.hint}>Total pieces across all customer orders for one delivery day</Text>
              <TextInput
                style={s.input}
                value={maxQty}
                onChangeText={setMaxQty}
                keyboardType="number-pad"
                placeholder="e.g., 100"
                placeholderTextColor="#999"
              />

              <TouchableOpacity
                style={[s.saveBtn, saving && s.saveBtnDisabled]}
                onPress={handleSave}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={s.saveBtnText}>{editing ? 'Update' : 'Create'} Restriction</Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8f5f0' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f8f5f0' },
  header: { flexDirection: 'row', alignItems: 'center', padding: 16, paddingTop: 20, borderBottomWidth: 1, borderColor: '#e0d6cc' },
  backBtn: { padding: 8, marginRight: 8 },
  title: { fontSize: 18, fontWeight: 'bold', color: '#333', flex: 1 },
  addBtn: { padding: 4 },
  list: { padding: 12, paddingBottom: 100 },
  empty: { alignItems: 'center', paddingTop: 60 },
  emptyText: { fontSize: 16, color: '#999', marginTop: 12 },
  emptySubtext: { fontSize: 13, color: '#bbb', marginTop: 4 },
  card: { backgroundColor: '#fff', borderRadius: 10, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: '#e0d6cc' },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  productName: { fontSize: 15, fontWeight: '700', color: '#333', flex: 1 },
  cardActions: { flexDirection: 'row', gap: 10 },
  editBtn: { padding: 4 },
  deleteBtn: { padding: 4 },
  restriction: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  restrictionText: { fontSize: 13, color: '#555' },
  noRestriction: { fontSize: 12, color: '#bbb', fontStyle: 'italic' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, maxHeight: '85%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  modalTitle: { fontSize: 18, fontWeight: 'bold', color: '#333' },
  label: { fontSize: 14, fontWeight: '700', color: '#555', marginBottom: 6 },
  hint: { fontSize: 11, color: '#999', marginBottom: 8 },
  editProductName: { fontSize: 16, fontWeight: 'bold', color: '#8B4513', marginBottom: 16, padding: 12, backgroundColor: '#faf5ef', borderRadius: 8 },
  pickerWrap: { borderWidth: 1, borderColor: '#ddd', borderRadius: 8, overflow: 'hidden', marginBottom: 16, backgroundColor: '#fff' },
  daysGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dayChip: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 8, borderWidth: 1.5, borderColor: '#ddd', backgroundColor: '#fff' },
  dayChipActive: { backgroundColor: '#e65100', borderColor: '#e65100' },
  dayChipText: { fontSize: 14, fontWeight: '600', color: '#555' },
  dayChipTextActive: { color: '#fff' },
  input: { borderWidth: 1, borderColor: '#ddd', borderRadius: 8, padding: 12, fontSize: 16, backgroundColor: '#fff', marginBottom: 16 },
  saveBtn: { backgroundColor: '#8B4513', borderRadius: 10, padding: 16, alignItems: 'center', marginTop: 8, marginBottom: 20 },
  saveBtnDisabled: { opacity: 0.5 },
  saveBtnText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
});
