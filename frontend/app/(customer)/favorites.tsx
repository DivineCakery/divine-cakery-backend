import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  RefreshControl,
  TextInput,
} from 'react-native';
import { showAlert } from '../../utils/alerts';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import apiService from '../../services/api';
import { useCartStore, useAuthStore } from '../../store';

export default function FavoritesScreen() {
  const router = useRouter();
  const [favorites, setFavorites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [quantities, setQuantities] = useState<{ [key: string]: number }>({});
  
  const addItem = useCartStore((state) => state.addItem);
  const { logout } = useAuthStore();
  const isFetchingRef = React.useRef(false);

  const handleLogout = () => {
    showAlert('Logout', 'Are you sure you want to logout?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Logout',
        style: 'destructive',
        onPress: async () => {
          await logout();
          router.replace('/');
        },
      },
    ]);
  };

  // Refresh favorites when screen comes into focus
  useFocusEffect(
    React.useCallback(() => {
      // Prevent multiple simultaneous calls
      if (isFetchingRef.current) {
        console.log('⏭️ Skipping fetch - already in progress');
        return;
      }

      const fetchData = async () => {
        try {
          isFetchingRef.current = true;
          setLoading(true);
          console.log('🔄 Fetching favorites...');
          const data = await apiService.getFavorites();
          console.log('✅ Favorites fetched successfully:', {
            count: data?.length || 0,
            isArray: Array.isArray(data),
            data: data
          });
          setFavorites(data);
        } catch (error: any) {
          console.error('❌ Error fetching favorites:', error);
          console.error('Error details:', {
            status: error.response?.status,
            message: error.message,
            data: error.response?.data
          });
          
          if (error.response?.status === 401) {
            showAlert('Session Expired', 'Your session has expired. Please log in again.', [
              {
                text: 'OK',
                onPress: () => {
                  logout();
                  router.replace('/');
                }
              }
            ]);
          } else {
            const errorMsg = error.response?.data?.detail || error.message || 'Failed to load favorites';
            showAlert('Error', errorMsg);
          }
        } finally {
          isFetchingRef.current = false;
          setLoading(false);
          setRefreshing(false);
        }
      };

      fetchData();
    }, [logout])
  );

  const fetchFavorites = async () => {
    if (isFetchingRef.current) {
      console.log('⏭️ Skipping fetch - already in progress');
      return;
    }

    try {
      isFetchingRef.current = true;
      setRefreshing(true);
      const data = await apiService.getFavorites();
      setFavorites(data);
    } catch (error: any) {
      console.error('Error fetching favorites:', error);
      const errorMsg = error.response?.data?.detail || error.message || 'Failed to load favorites';
      showAlert('Error', errorMsg);
    } finally {
      isFetchingRef.current = false;
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchFavorites();
  };

  const getQuantity = (productId: string) => {
    return quantities[productId] || 1;
  };

  const increaseQuantity = (productId: string) => {
    setQuantities(prev => ({
      ...prev,
      [productId]: (prev[productId] || 1) + 1
    }));
  };

  const decreaseQuantity = (productId: string) => {
    setQuantities(prev => ({
      ...prev,
      [productId]: Math.max(1, (prev[productId] || 1) - 1)
    }));
  };

  const setQuantityDirectly = (productId: string, value: string) => {
    const numValue = parseInt(value) || 0;
    if (numValue >= 0) {
      setQuantities(prev => ({
        ...prev,
        [productId]: numValue
      }));
    }
  };

  const handleQuantityBlur = (productId: string) => {
    // Ensure minimum of 1 when user finishes editing
    setQuantities(prev => ({
      ...prev,
      [productId]: Math.max(1, prev[productId] || 1)
    }));
  };

  const handleRemoveFromFavorites = async (productId: string) => {
    try {
      await apiService.removeFromFavorites(productId);
      setFavorites(favorites.filter((item: any) => item.id !== productId));
      showAlert('Success', 'Removed from favorites');
    } catch (error) {
      console.error('Error removing favorite:', error);
      showAlert('Error', 'Failed to remove from favorites');
    }
  };

  const getDeliveryDateStr = () => {
    const now = new Date();
    const h = now.getHours();
    const del = new Date(now);
    if (h >= 4) del.setDate(del.getDate() + 1);
    return `${del.getFullYear()}-${String(del.getMonth() + 1).padStart(2, '0')}-${String(del.getDate()).padStart(2, '0')}`;
  };

  const handleAddToCart = async (product: any) => {
    const quantity = getQuantity(product.id);
    try {
      const deliveryDate = getDeliveryDateStr();
      const check = await apiService.checkProductRestriction(product.id, quantity, deliveryDate);
      if (!check.allowed) {
        showAlert('Order Restriction', check.message);
        return;
      }
    } catch (e) {
      // Allow order if check fails
    }
    addItem(product, quantity);
    showAlert('Success', `${quantity} ${product.unit}(s) of ${product.name} added to cart`);
    setQuantities(prev => {
      const newQuantities = { ...prev };
      delete newQuantities[product.id];
      return newQuantities;
    });
  };

  const renderFavoriteItem = ({ item }: any) => (
    <View style={styles.productCard}>
      <View style={styles.productInfo}>
        <View style={styles.headerRow}>
          <TouchableOpacity
            style={styles.heartButton}
            onPress={() => handleRemoveFromFavorites(item.id)}
          >
            <Ionicons name="heart" size={24} color="#FF0000" />
          </TouchableOpacity>
        </View>
          <View style={styles.productHeader}>
            <Text style={styles.productName}>{item.name}</Text>
            {item.food_type && (
              <View style={[styles.fssaiBadge, item.food_type === 'veg' ? styles.vegBadge : styles.nonVegBadge]}>
                <View style={[styles.fssaiDot, item.food_type === 'veg' ? styles.vegDot : styles.nonVegDot]} />
              </View>
            )}
          </View>
          <Text style={styles.productCategory}>{item.category}</Text>
          {item.description && (
            <Text style={styles.productDescription} numberOfLines={2}>
              {item.description}
            </Text>
          )}
          {item.shelf_life && (
            <View style={styles.infoRow}>
              <Ionicons name="time-outline" size={14} color="#666" />
              <Text style={styles.infoText}>Shelf Life: {item.shelf_life}</Text>
            </View>
          )}
          {item.storage_instructions && (
            <View style={styles.infoRow}>
              <Ionicons name="snow-outline" size={14} color="#666" />
              <Text style={styles.infoText} numberOfLines={1}>{item.storage_instructions}</Text>
            </View>
          )}
          
          {/* More Details Button */}
          <TouchableOpacity
            style={styles.moreDetailsButton}
            onPress={() => router.push(`/(customer)/product-detail?id=${item.id}`)}
          >
            <Text style={styles.moreDetailsText}>Details with photos</Text>
            <Ionicons name="chevron-forward" size={16} color="#8B4513" />
          </TouchableOpacity>

          <View style={styles.productFooter}>
            <View>
              <View style={styles.priceRow}>
                {item.mrp && item.mrp > item.price && (
                  <Text style={styles.mrpText}>₹{item.mrp.toFixed(2)}</Text>
                )}
                <Text style={styles.priceText}>₹{item.price.toFixed(2)}</Text>
              </View>
              <Text style={styles.unitText}>per {item.unit}</Text>
            </View>
            <View style={styles.actionButtons}>
              <View style={styles.quantityControls}>
                <TouchableOpacity
                  style={styles.quantityButton}
                  onPress={() => decreaseQuantity(item.id)}
                >
                  <Ionicons name="remove" size={16} color="#8B4513" />
                </TouchableOpacity>
                <TextInput
                  style={styles.quantityInput}
                  value={getQuantity(item.id).toString()}
                  onChangeText={(value) => setQuantityDirectly(item.id, value)}
                  onBlur={() => handleQuantityBlur(item.id)}
                  keyboardType="number-pad"
                  selectTextOnFocus={true}
                  maxLength={4}
                />
                <TouchableOpacity
                  style={styles.quantityButton}
                  onPress={() => increaseQuantity(item.id)}
                >
                  <Ionicons name="add" size={16} color="#8B4513" />
                </TouchableOpacity>
              </View>
              <TouchableOpacity
                style={styles.addButton}
                onPress={() => handleAddToCart(item)}
              >
                <Ionicons name="cart" size={20} color="#fff" />
              </TouchableOpacity>
            </View>
          </View>
        </View>
    </View>
  );

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#8B4513" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Ionicons name="heart" size={24} color="#fff" />
          <Text style={styles.headerTitle}>My Favorites</Text>
        </View>
        <TouchableOpacity onPress={handleLogout} style={styles.logoutButton}>
          <Ionicons name="log-out-outline" size={24} color="#fff" />
        </TouchableOpacity>
      </View>

      <FlatList
        data={favorites}
        renderItem={renderFavoriteItem}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContainer}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#8B4513']} />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Ionicons name="heart-outline" size={80} color="#ccc" />
            <Text style={styles.emptyText}>No favorites yet</Text>
            <Text style={styles.emptySubtext}>Tap the heart icon on products to save them here</Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFF8DC',
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFF8DC',
  },
  header: {
    backgroundColor: '#8B4513',
    padding: 8,
    paddingTop: 35,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#fff',
  },
  logoutButton: {
    padding: 6,
  },
  listContainer: {
    padding: 12,
    paddingBottom: 100,
  },
  productCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    marginBottom: 12,
    overflow: 'hidden',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginBottom: 8,
  },
  heartButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderRadius: 20,
    padding: 8,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
    borderWidth: 1,
    borderColor: '#FFE4E4',
  },
  productInfo: {
    padding: 12,
  },
  productHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 5,
  },
  productName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
    flex: 1,
  },
  fssaiBadge: {
    width: 20,
    height: 20,
    borderRadius: 3,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  vegBadge: {
    borderColor: '#00A651',
    backgroundColor: '#fff',
  },
  nonVegBadge: {
    borderColor: '#8B4513',
    backgroundColor: '#fff',
  },
  fssaiDot: {
    width: 8,
    height: 8,
    borderRadius: 2,
  },
  vegDot: {
    backgroundColor: '#00A651',
  },
  nonVegDot: {
    width: 0,
    height: 0,
    backgroundColor: 'transparent',
    borderStyle: 'solid',
    borderLeftWidth: 4,
    borderRightWidth: 4,
    borderBottomWidth: 7,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderBottomColor: '#8B4513',
    transform: [{ rotate: '180deg' }],
  },
  productCategory: {
    fontSize: 12,
    color: '#888',
    marginBottom: 5,
  },
  productDescription: {
    fontSize: 13,
    color: '#666',
    marginBottom: 8,
    lineHeight: 18,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    gap: 4,
  },
  infoText: {
    fontSize: 12,
    color: '#666',
    flex: 1,
  },
  moreDetailsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    marginTop: 10,
    marginBottom: 5,
    borderTopWidth: 1,
    borderTopColor: '#eee',
  },
  moreDetailsText: {
    fontSize: 13,
    color: '#8B4513',
    fontWeight: '600',
    marginRight: 4,
  },
  productFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 2,
  },
  mrpText: {
    fontSize: 12,
    color: '#999',
    textDecorationLine: 'line-through',
    marginRight: 6,
  },
  priceText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#8B4513',
  },
  unitText: {
    fontSize: 11,
    color: '#666',
  },
  actionButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  quantityControls: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f5f5f5',
    borderRadius: 8,
    paddingHorizontal: 4,
  },
  quantityButton: {
    width: 28,
    height: 28,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 6,
  },
  quantityText: {
    fontSize: 14,
    fontWeight: 'bold',
    marginHorizontal: 12,
    minWidth: 20,
    textAlign: 'center',
  },
  quantityInput: {
    fontSize: 14,
    fontWeight: 'bold',
    minWidth: 40,
    textAlign: 'center',
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#8B4513',
    borderRadius: 6,
    paddingVertical: 4,
    paddingHorizontal: 6,
    marginHorizontal: 4,
  },
  addButton: {
    backgroundColor: '#8B4513',
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 80,
  },
  emptyText: {
    fontSize: 18,
    color: '#999',
    marginTop: 15,
    fontWeight: 'bold',
  },
  emptySubtext: {
    fontSize: 14,
    color: '#ccc',
    marginTop: 8,
    textAlign: 'center',
    paddingHorizontal: 40,
  },
});
