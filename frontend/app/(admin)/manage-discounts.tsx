import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  TextInput,
  Modal,
} from 'react-native';
import { showAlert } from '../../utils/alerts';
import { Ionicons } from '@expo/vector-icons';
import apiService from '../../services/api';
import { useAuthStore } from '../../store';
import { useRouter } from 'expo-router';
import { DateField } from '../../components/DateField';

export default function ManageDiscountsScreen() {
  const [discounts, setDiscounts] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingDiscount, setEditingDiscount] = useState<any>(null);
  const [formData, setFormData] = useState({
    customer_id: '',
    discount_type: 'percentage',
    discount_value: '',
    start_date: '',
    end_date: '',
  });
  const { user } = useAuthStore();
  const router = useRouter();
  const [customerDropdownOpen, setCustomerDropdownOpen] = useState(false);
  const [customerSearch, setCustomerSearch] = useState('');

  useEffect(() => {
    const loadData = async () => {
      await Promise.all([fetchUsers(), fetchDiscounts()]);
    };
    loadData();
  }, []);

  const fetchDiscounts = async () => {
    try {
      const data = await apiService.getAllDiscounts();
      setDiscounts(data);
    } catch (error) {
      console.error('Error fetching discounts:', error);
      showAlert('Error', 'Failed to load discounts');
    }
  };

  const fetchUsers = async () => {
    try {
      const data = await apiService.getAllUsers();
      // Filter only customers
      const customers = data.filter((u: any) => u.role === 'customer');
      setUsers(customers);
    } catch (error) {
      console.error('Error fetching users:', error);
    } finally {
      setLoading(false);
    }
  };

  const getLocalDateStr = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${dd}`;
  };

  const openAddModal = () => {
    setEditingDiscount(null);
    setFormData({
      customer_id: '',
      discount_type: 'percentage',
      discount_value: '',
      start_date: getLocalDateStr(new Date()),
      end_date: getLocalDateStr(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)),
    });
    setModalVisible(true);
  };

  const openEditModal = (discount: any) => {
    setEditingDiscount(discount);
    setFormData({
      customer_id: discount.customer_id,
      discount_type: discount.discount_type,
      discount_value: discount.discount_value.toString(),
      start_date: getLocalDateStr(new Date(discount.start_date)),
      end_date: getLocalDateStr(new Date(discount.end_date)),
    });
    setModalVisible(true);
  };

  const handleSave = async () => {
    console.log('handleSave called');
    console.log('Form data:', formData);
    
    if (!formData.customer_id || !formData.discount_value || !formData.start_date || !formData.end_date) {
      showAlert('Error', 'Please fill all fields');
      return;
    }

    const value = parseFloat(formData.discount_value);
    if (isNaN(value) || value <= 0) {
      showAlert('Error', 'Please enter valid discount value');
      return;
    }

    if (formData.discount_type === 'percentage' && value > 100) {
      showAlert('Error', 'Percentage cannot exceed 100%');
      return;
    }

    setSaving(true);
    try {
      const discountData = {
        customer_id: formData.customer_id,
        discount_type: formData.discount_type,
        discount_value: value,
        start_date: new Date(formData.start_date + 'T00:00:00+05:30').toISOString(),
        end_date: new Date(formData.end_date + 'T23:59:59+05:30').toISOString(),
      };

      console.log('Sending discount data:', discountData);

      if (editingDiscount) {
        await apiService.updateDiscount(editingDiscount.id, discountData);
        showAlert('Success', 'Discount updated successfully');
      } else {
        await apiService.createDiscount(discountData);
        showAlert('Success', 'Discount created successfully');
      }

      setModalVisible(false);
      fetchDiscounts();
    } catch (error: any) {
      console.error('Error saving discount:', error);
      console.error('Error response:', error.response?.data);
      showAlert('Error', error.response?.data?.detail || 'Failed to save discount');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (discountId: string) => {
    showAlert(
      'Delete Discount',
      'Are you sure you want to delete this discount?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await apiService.deleteDiscount(discountId);
              showAlert('Success', 'Discount deleted');
              fetchDiscounts();
            } catch (error) {
              showAlert('Error', 'Failed to delete discount');
            }
          },
        },
      ]
    );
  };

  const getUserName = (customerId: string) => {
    const user = users.find(u => u.id === customerId);
    return user ? user.username : 'Unknown customer';
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#8B4513" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} testID="discounts-back-btn">
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { flex: 1 }]}>Manage Discounts</Text>
        <TouchableOpacity style={styles.addButton} onPress={openAddModal}>
          <Ionicons name="add-circle" size={28} color="#fff" />
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.content} contentContainerStyle={{paddingBottom: 100}}>
        {discounts.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Ionicons name="pricetag-outline" size={60} color="#999" />
            <Text style={styles.emptyText}>No discounts yet</Text>
          </View>
        ) : (
          discounts.map((discount) => (
            <View key={discount.id} style={styles.discountCard}>
              <View style={styles.discountHeader}>
                <Text style={styles.customerName}>{getUserName(discount.customer_id)}</Text>
                <View style={[styles.badge, discount.is_active ? styles.activeBadge : styles.inactiveBadge]}>
                  <Text style={styles.badgeText}>{discount.is_active ? 'ACTIVE' : 'INACTIVE'}</Text>
                </View>
              </View>

              <View style={styles.discountInfo}>
                <View style={styles.infoRow}>
                  <Ionicons name="pricetag" size={18} color="#8B4513" />
                  <Text style={styles.infoText}>
                    {discount.discount_type === 'percentage' 
                      ? `${discount.discount_value}% OFF` 
                      : `₹${discount.discount_value} OFF`}
                  </Text>
                </View>

                <View style={styles.infoRow}>
                  <Ionicons name="calendar" size={18} color="#8B4513" />
                  <Text style={styles.infoText}>
                    {new Date(discount.start_date).toLocaleDateString('en-IN')} - {new Date(discount.end_date).toLocaleDateString('en-IN')}
                  </Text>
                </View>
              </View>

              <View style={styles.actions}>
                <TouchableOpacity
                  style={styles.editButton}
                  onPress={() => openEditModal(discount)}
                >
                  <Ionicons name="create" size={18} color="#fff" />
                  <Text style={styles.buttonText}>Edit</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.deleteButton}
                  onPress={() => handleDelete(discount.id)}
                >
                  <Ionicons name="trash" size={18} color="#fff" />
                  <Text style={styles.buttonText}>Delete</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))
        )}
      </ScrollView>

      {/* Add/Edit Modal */}
      <Modal 
        visible={modalVisible} 
        animationType="slide"
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.fullScreenModal}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => setModalVisible(false)} style={styles.backBtn} testID="discount-modal-back-btn">
              <Ionicons name="arrow-back" size={24} color="#fff" />
            </TouchableOpacity>
            <Text style={[styles.modalTitle, { flex: 1 }]}>{editingDiscount ? 'Edit' : 'Add'} Discount</Text>
          </View>

          <ScrollView style={styles.modalForm} contentContainerStyle={{paddingBottom: 40}}>
            <Text style={styles.label}>Customer *</Text>
            <TouchableOpacity
              style={styles.dropdownField}
              onPress={() => setCustomerDropdownOpen(!customerDropdownOpen)}
              testID="discount-customer-dropdown"
            >
              <Text style={[styles.dropdownText, !formData.customer_id && { color: '#999' }]}>
                {formData.customer_id ? getUserName(formData.customer_id) : 'Select customer'}
              </Text>
              <Ionicons name={customerDropdownOpen ? 'chevron-up' : 'chevron-down'} size={20} color="#8B4513" />
            </TouchableOpacity>
            {customerDropdownOpen && (
              <View style={styles.dropdownList}>
                <TextInput
                  style={styles.dropdownSearch}
                  placeholder="Search customer..."
                  value={customerSearch}
                  onChangeText={setCustomerSearch}
                  testID="discount-customer-search"
                />
                <ScrollView style={{ maxHeight: 250 }} nestedScrollEnabled>
                  {users
                    .filter((u) => `${u.username} ${u.business_name || ''}`.toLowerCase().includes(customerSearch.toLowerCase()))
                    .map((u) => (
                      <TouchableOpacity
                        key={u.id}
                        style={[styles.dropdownItem, formData.customer_id === u.id && styles.dropdownItemActive]}
                        onPress={() => {
                          setFormData({ ...formData, customer_id: u.id });
                          setCustomerDropdownOpen(false);
                          setCustomerSearch('');
                        }}
                        testID={`discount-customer-option-${u.id}`}
                      >
                        <Text style={[styles.dropdownItemText, formData.customer_id === u.id && { color: '#fff' }]}>{u.username}</Text>
                      </TouchableOpacity>
                    ))}
                </ScrollView>
              </View>
            )}

            <Text style={styles.label}>Discount Type *</Text>
            <View style={styles.typeContainer}>
              <TouchableOpacity
                style={[
                  styles.typeButton,
                  formData.discount_type === 'percentage' && styles.typeButtonActive,
                ]}
                onPress={() => {
                  console.log('Type selected: percentage');
                  setFormData({ ...formData, discount_type: 'percentage' });
                }}
              >
                <Text style={[
                  styles.typeButtonText,
                  formData.discount_type === 'percentage' && styles.typeButtonTextActive,
                ]}>
                  Percentage (%)
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.typeButton,
                  formData.discount_type === 'fixed' && styles.typeButtonActive,
                ]}
                onPress={() => {
                  console.log('Type selected: fixed');
                  setFormData({ ...formData, discount_type: 'fixed' });
                }}
              >
                <Text style={[
                  styles.typeButtonText,
                  formData.discount_type === 'fixed' && styles.typeButtonTextActive,
                ]}>
                  Fixed Amount (₹)
                </Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.label}>
              Discount Value * {formData.discount_type === 'percentage' ? '(0-100)' : '(₹)'}
            </Text>
            <TextInput
              style={styles.input}
              placeholder={formData.discount_type === 'percentage' ? 'e.g. 10' : 'e.g. 50'}
              value={formData.discount_value}
              onChangeText={(text) => {
                console.log('Value changed:', text);
                setFormData({ ...formData, discount_value: text });
              }}
              keyboardType="numeric"
            />

            <Text style={styles.label}>Start Date *</Text>
            <DateField
              value={formData.start_date}
              onChange={(v) => setFormData((f) => ({ ...f, start_date: v }))}
              testID="discount-start-date"
            />

            <Text style={styles.label}>End Date *</Text>
            <DateField
              value={formData.end_date}
              onChange={(v) => setFormData((f) => ({ ...f, end_date: v }))}
              testID="discount-end-date"
            />

            <TouchableOpacity 
              style={[styles.saveButton, saving && styles.saveButtonDisabled]} 
              onPress={() => {
                console.log('Save button pressed!');
                handleSave();
              }}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.saveButtonText}>
                  {editingDiscount ? 'Update' : 'Create'} Discount
                </Text>
              )}
            </TouchableOpacity>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFF8DC' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    paddingTop: 50,
    backgroundColor: '#8B4513',
  },
  backBtn: { padding: 4, marginRight: 12 },
  dropdownField: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#f5f5f5', borderWidth: 1, borderColor: '#ddd', borderRadius: 8, padding: 12, marginBottom: 10 },
  dropdownText: { fontSize: 16, color: '#333', flex: 1 },
  dropdownList: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#ddd', borderRadius: 8, marginBottom: 15, padding: 8 },
  dropdownSearch: { backgroundColor: '#f5f5f5', borderRadius: 6, padding: 10, fontSize: 15, marginBottom: 6 },
  dropdownItem: { paddingVertical: 10, paddingHorizontal: 8, borderRadius: 6 },
  dropdownItemActive: { backgroundColor: '#8B4513' },
  dropdownItemText: { fontSize: 15, color: '#333' },
  headerTitle: { fontSize: 24, fontWeight: 'bold', color: '#fff' },
  addButton: { padding: 5 },
  content: { flex: 1, padding: 15 },
  emptyContainer: { alignItems: 'center', paddingVertical: 60 },
  emptyText: { fontSize: 18, color: '#999', marginTop: 10 },
  discountCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 15,
    marginBottom: 15,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  discountHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  customerName: { fontSize: 18, fontWeight: 'bold', color: '#333' },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  activeBadge: { backgroundColor: '#4CAF50' },
  inactiveBadge: { backgroundColor: '#999' },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: 'bold' },
  discountInfo: { marginBottom: 12 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  infoText: { fontSize: 14, color: '#666' },
  actions: { flexDirection: 'row', gap: 10 },
  editButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FF9800',
    padding: 10,
    borderRadius: 8,
  },
  deleteButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#f44336',
    padding: 10,
    borderRadius: 8,
  },
  buttonText: { color: '#fff', fontSize: 14, fontWeight: 'bold' },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullScreenModal: {
    flex: 1,
    backgroundColor: '#FFF8DC',
  },
  modalContent: {
    backgroundColor: '#fff',
    borderRadius: 20,
    width: '90%',
    maxHeight: '80%',
    padding: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    paddingTop: 50,
    backgroundColor: '#8B4513',
  },
  modalTitle: { fontSize: 22, fontWeight: 'bold', color: '#fff' },
  form: { flex: 1 },
  modalForm: { 
    flex: 1,
    padding: 20,
  },
  customerScroll: {
    marginBottom: 15,
  },
  label: { fontSize: 16, fontWeight: '600', color: '#333', marginBottom: 8, marginTop: 10 },
  input: {
    backgroundColor: '#f5f5f5',
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 10,
    padding: 12,
    fontSize: 16,
    marginBottom: 15,
  },
  pickerContainer: { marginBottom: 15 },
  customerChip: {
    backgroundColor: '#f5f5f5',
    borderWidth: 2,
    borderColor: '#8B4513',
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 20,
    marginRight: 10,
  },
  customerChipActive: { backgroundColor: '#8B4513' },
  customerChipText: { color: '#8B4513', fontWeight: 'bold' },
  customerChipTextActive: { color: '#fff' },
  typeContainer: { flexDirection: 'row', gap: 10, marginBottom: 15 },
  typeButton: {
    flex: 1,
    backgroundColor: '#f5f5f5',
    borderWidth: 2,
    borderColor: '#8B4513',
    padding: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  typeButtonActive: { backgroundColor: '#8B4513' },
  typeButtonText: { color: '#8B4513', fontWeight: 'bold' },
  typeButtonTextActive: { color: '#fff' },
  saveButton: {
    backgroundColor: '#8B4513',
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 10,
    marginBottom: 20,
  },
  saveButtonDisabled: {
    backgroundColor: '#999',
  },
  saveButtonText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
});
