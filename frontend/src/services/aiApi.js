import axios from 'axios';

const aiApi = axios.create({
  baseURL: '/ai',
});

export async function detectProducts(imageFile) {
  const formData = new FormData();
  formData.append('image', imageFile);
  const { data } = await aiApi.post('/detect', formData);
  return data;
}

/**
 * Inventory-aware detection for the scanner.
 * @param {Blob} imageBlob  - Frame captured from camera
 * @param {Array<{id,name}>} inventory - Shop's products
 * @returns {Promise<{status, matches, image_width, image_height, processing_time_ms, message}>}
 */
export async function detectWithInventory(imageBlob, inventory = []) {
  const formData = new FormData();
  formData.append('image', imageBlob, 'scan.jpg');
  formData.append('products', JSON.stringify(inventory));
  const { data } = await aiApi.post('/detect-inventory', formData);
  return data;
}
