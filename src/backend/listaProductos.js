import axios from 'axios';

export const listaProducto = () => {
    return axios.get('http://localhost:8084/api/producto');
}