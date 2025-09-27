import React, { useState, useEffect, createContext, useContext } from 'react';
import { initializeApp } from 'firebase/app';
import {
	getAuth,
	signInAnonymously,
	signInWithCustomToken,
	onAuthStateChanged,
	signOut,
} from 'firebase/auth';
import {
	getFirestore,
	doc,
	setDoc,
	deleteDoc,
	onSnapshot,
	collection,
	query,
} from 'firebase/firestore';

// --- CONFIGURACIÓN DE FIREBASE Y CONTEXTO ---

// Variables Globales disponibles en el entorno de Canvas
const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';
const firebaseConfig =
	typeof __firebase_config !== 'undefined' ? JSON.parse(__firebase_config) : {};
const initialAuthToken =
	typeof __initial_auth_token !== 'undefined' ? __initial_auth_token : null;

// Inicializar Firebase
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);

// Contexto de la Aplicación
const AppContext = createContext();

const useApp = () => useContext(AppContext);

// --- COMPONENTE PRINCIPAL DE FIREBASE / AUTH ---

const FirebaseProvider = ({ children }) => {
	const [user, setUser] = useState(null);
	const [userId, setUserId] = useState(null);
	const [authReady, setAuthReady] = useState(false);

	useEffect(() => {
		// 1. Manejo de autenticación
		const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
			if (currentUser) {
				// Usuario autenticado o anónimo
				setUser(currentUser);
				setUserId(currentUser.uid);
			} else {
				// Si no hay usuario, iniciar sesión anónimamente si no hay token inicial
				if (!initialAuthToken) {
					try {
						const anonymousUser = await signInAnonymously(auth);
						setUser(anonymousUser.user);
						setUserId(anonymousUser.user.uid);
					} catch (error) {
						console.error('Error al iniciar sesión anónimamente:', error);
					}
				}
			}
			setAuthReady(true);
		});

		// Intentar iniciar sesión con Custom Token si está disponible
		const customTokenSignIn = async () => {
			if (initialAuthToken) {
				try {
					await signInWithCustomToken(auth, initialAuthToken);
				} catch (error) {
					console.error('Error al iniciar sesión con Custom Token:', error);
				}
			}
		};

		if (initialAuthToken) {
			customTokenSignIn();
		}

		return () => unsubscribe();
	}, []);

	const value = {
		db,
		auth,
		user,
		userId,
		authReady,
		signOut: () => signOut(auth),
	};

	return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

// --- SERVICIOS DE PRODUCTOS (Lógica de Firestore) ---

const PRODUCT_COLLECTION = `artifacts/${appId}/public/data/productos`;

// Función para guardar o actualizar un producto
const saveProduct = async (productData, userId) => {
	if (!productData.ean) {
		throw new Error('El EAN del producto es obligatorio.');
	}

	const docRef = doc(db, PRODUCT_COLLECTION, productData.ean);

	const dataToSave = {
		...productData,
		// Almacenamos el userId que creó o modificó el producto
		usuarioId: userId,
		fechaCreacion: productData.fechaCreacion || new Date().toISOString(),
		fechaModificacion: new Date().toISOString(),
	};

	await setDoc(docRef, dataToSave);
};

// Función para eliminar un producto
const deleteProduct = async (ean) => {
	const docRef = doc(db, PRODUCT_COLLECTION, ean);
	await deleteDoc(docRef);
};

// Hook para escuchar la lista de productos en tiempo real
const useProducts = (authReady) => {
	const [products, setProducts] = useState([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState(null);

	useEffect(() => {
		if (!authReady) {
			setLoading(true);
			return;
		}

		setLoading(true);
		const q = query(collection(db, PRODUCT_COLLECTION));

		const unsubscribe = onSnapshot(
			q,
			(snapshot) => {
				try {
					const productList = [];
					snapshot.forEach((doc) => {
						productList.push({ id: doc.id, ...doc.data() });
					});
					setProducts(productList);
					setError(null);
				} catch (err) {
					console.error('Error al obtener productos:', err);
					setError('No se pudieron cargar los productos.');
					setProducts([]);
				} finally {
					setLoading(false);
				}
			},
			(err) => {
				console.error('Error en onSnapshot:', err);
				setError('Error de conexión con la base de datos.');
				setLoading(false);
			}
		);

		return () => unsubscribe();
	}, [authReady]);

	return { products, loading, error };
};

// --- COMPONENTES DE VISTAS (Páginas) ---

// Componente para la Navegación Lateral (Sidebar)
const Sidebar = ({ onNavigate }) => (
	<div className="w-48 bg-gray-700 h-full p-4 space-y-2 flex flex-col rounded-l-xl">
		{[
			'Usuario',
			'Clientes',
			'Producto',
			'Inventario',
			'Ventas',
			'Pedidos',
			'Compras',
			'Facturación',
			'Proveedores',
			'Reportes',
		].map((item) => (
			<button
				key={item}
				onClick={() => onNavigate(item)}
				className={`w-full text-left p-3 rounded-lg font-semibold transition duration-200 
                            ${
															item === 'Producto'
																? 'bg-indigo-600 text-white shadow-lg'
																: 'bg-gray-600 text-gray-200 hover:bg-gray-500'
														}`}
			>
				{item}
			</button>
		))}
	</div>
);

// Componente de encabezado
const Header = ({ title }) => (
	<div className="flex justify-between items-center p-4 bg-teal-500 text-white rounded-tr-xl shadow-md">
		<h1 className="text-2xl font-black">{title}</h1>
		<div className="flex items-center space-x-4">
			<span className="text-sm">Domingo, 29 de junio de 2025</span>
			<div className="w-8 h-8 bg-white rounded-full flex items-center justify-center text-teal-500 font-bold">
				EH
			</div>
		</div>
	</div>
);

// Componente para el mensaje de estado (éxito/error)
const StatusMessage = ({ message, type, onClose }) => {
	if (!message) return null;

	const baseStyle =
		'p-4 rounded-xl text-white font-semibold mb-4 flex justify-between items-center shadow-lg';
	const colorStyle = type === 'error' ? 'bg-red-500' : 'bg-green-500';

	return (
		<div className={`${baseStyle} ${colorStyle}`}>
			<span>{message}</span>
			<button onClick={onClose} className="ml-4 font-bold">
				&times;
			</button>
		</div>
	);
};

// Componente para el formulario de Creación/Edición de Producto
const ProductForm = ({ productToEdit, onSave, onCancel, showMessage }) => {
	const initialState = {
		ean: '',
		referencia: '',
		gramos: '',
		tamaño: '',
		color: '',
		valorUnitario: '',
		imagen: '',
	};

	const [product, setProduct] = useState(productToEdit || initialState);
	const isEditing = !!productToEdit;

	useEffect(() => {
		setProduct(productToEdit || initialState);
	}, [productToEdit]);

	const handleChange = (e) => {
		const { name, value } = e.target;
		setProduct((prev) => ({ ...prev, [name]: value }));
	};

	const handleSubmit = async (e) => {
		e.preventDefault();

		if (!product.ean || !product.referencia || !product.valorUnitario) {
			showMessage(
				'Por favor, complete los campos obligatorios (EAN, Referencia, Valor Unitario).',
				'error'
			);
			return;
		}

		try {
			await onSave(product);
			// Solo limpiar si es un formulario de creación
			if (!isEditing) {
				setProduct(initialState);
			}
			showMessage(
				`Producto ${isEditing ? 'actualizado' : 'creado'} con éxito.`,
				'success'
			);
		} catch (error) {
			console.error('Error al guardar el producto:', error);
			showMessage('Error al guardar el producto.', 'error');
		}
	};

	const fields = [
		{ label: 'Ean', name: 'ean', type: 'text', disabled: isEditing },
		{ label: 'Referencia', name: 'referencia', type: 'text' },
		{ label: 'Gramos', name: 'gramos', type: 'text' },
		{ label: 'Tamaño', name: 'tamaño', type: 'text' },
		{ label: 'Color', name: 'color', type: 'text' },
		{ label: 'Valor Unitario', name: 'valorUnitario', type: 'text' },
		{ label: 'URL Imagen', name: 'imagen', type: 'text' },
	];

	const inputClasses =
		'p-2 border border-gray-300 rounded-lg w-full bg-gray-100 focus:bg-white focus:border-indigo-500 transition duration-200';

	return (
		<div className="p-8 bg-white rounded-xl shadow-xl">
			<h2 className="text-xl font-bold mb-6 text-gray-800">
				{isEditing ? 'Editar Producto' : 'Crear Producto'}
			</h2>
			<form
				onSubmit={handleSubmit}
				className="grid grid-cols-1 md:grid-cols-2 gap-6"
			>
				{/* Campo de URL de Imagen separado para la previsualización (mock) */}
				<div className="md:col-span-2 flex items-center space-x-4">
					<label className="text-gray-600 font-medium w-36">Imagen:</label>
					<input
						type="text"
						name="imagen"
						value={product.imagen}
						onChange={handleChange}
						placeholder="URL de la imagen"
						className={inputClasses + ' flex-grow'}
					/>
				</div>

				{/* Campos del formulario */}
				{fields
					.filter((f) => f.name !== 'imagen')
					.map((field) => (
						<div key={field.name}>
							<label className="block text-gray-600 font-medium mb-1">
								{field.label}:
							</label>
							<input
								type={field.type}
								name={field.name}
								value={product[field.name] || ''}
								onChange={handleChange}
								disabled={field.disabled}
								className={
									field.disabled
										? inputClasses + ' cursor-not-allowed opacity-70'
										: inputClasses
								}
							/>
						</div>
					))}

				<div className="md:col-span-2 flex justify-center space-x-4 mt-6">
					<button
						type="button"
						onClick={onCancel}
						className="p-3 w-40 bg-gray-500 text-white font-bold rounded-xl hover:bg-gray-600 transition duration-200 shadow-md"
					>
						Cancelar
					</button>
					<button
						type="submit"
						className={`p-3 w-40 font-bold rounded-xl transition duration-200 shadow-md 
                                    ${
																			isEditing
																				? 'bg-purple-600 text-white hover:bg-purple-700'
																				: 'bg-green-500 text-white hover:bg-green-600'
																		}`}
					>
						{isEditing ? 'ACTUALIZAR' : 'CREAR'}
					</button>
				</div>
			</form>
		</div>
	);
};

// Componente de Lista de Productos
const ProductList = ({
	products,
	loading,
	error,
	onEdit,
	onDelete,
	onNavigate,
}) => {
	const [showDeleteConfirmation, setShowDeleteConfirmation] = useState(null); // Guarda el EAN del producto a eliminar
	const { userId } = useApp();

	if (loading)
		return (
			<div className="text-center p-8">
				<div className="animate-spin rounded-full h-8 w-8 border-b-2 border-teal-500 mx-auto mb-4"></div>
				<p className="text-gray-600">Cargando productos...</p>
			</div>
		);

	if (error)
		return (
			<div className="text-center p-8 text-red-600 font-semibold">
				Error: {error}
			</div>
		);

	if (products.length === 0)
		return (
			<div className="text-center p-8 bg-gray-50 rounded-xl shadow-inner">
				<p className="text-gray-500 mb-4">No hay productos registrados.</p>
				<button
					onClick={() => onNavigate('Crear Producto')}
					className="p-3 bg-green-500 text-white font-bold rounded-xl hover:bg-green-600 transition duration-200 shadow-lg"
				>
					CREAR PRODUCTO
				</button>
			</div>
		);

	const formatCurrency = (amount) => {
		const number = parseFloat(amount);
		if (isNaN(number)) return amount;
		return new Intl.NumberFormat('es-CO', {
			style: 'currency',
			currency: 'COP',
			minimumFractionDigits: 0,
		}).format(number);
	};

	// Modal de confirmación (custom, no usa alert())
	const DeleteConfirmationModal = ({ ean, onConfirm, onCancel }) => (
		<div className="fixed inset-0 bg-black bg-opacity-50 flex justify-center items-center z-50 p-4">
			<div className="bg-white p-8 rounded-xl shadow-2xl max-w-sm w-full text-center">
				<h3 className="text-xl font-bold text-red-600 mb-4">
					Confirmar Eliminación
				</h3>
				<p className="mb-6 text-gray-700">
					¿Está seguro de que desea eliminar el producto con EAN: **{ean}**?
					Esta acción es irreversible.
				</p>
				<div className="flex justify-center space-x-4">
					<button
						onClick={onCancel}
						className="p-3 flex-1 bg-gray-400 text-white font-semibold rounded-xl hover:bg-gray-500 transition duration-200"
					>
						Cancelar
					</button>
					<button
						onClick={() => onConfirm(ean)}
						className="p-3 flex-1 bg-red-600 text-white font-semibold rounded-xl hover:bg-red-700 transition duration-200"
					>
						Eliminar
					</button>
				</div>
			</div>
		</div>
	);

	const handleDeleteClick = (ean) => {
		setShowDeleteConfirmation(ean);
	};

	const handleConfirmDelete = async (ean) => {
		setShowDeleteConfirmation(null); // Cierra el modal inmediatamente
		await onDelete(ean); // Llama a la función de eliminación
	};

	const handleCancelDelete = () => {
		setShowDeleteConfirmation(null);
	};

	return (
		<div className="p-4">
			<div className="flex justify-between items-center mb-6">
				<h2 className="text-2xl font-bold text-gray-800">Lista de Productos</h2>
				<button
					onClick={() => onNavigate('Crear Producto')}
					className="p-3 bg-green-500 text-white font-bold rounded-xl hover:bg-green-600 transition duration-200 shadow-lg"
				>
					CREAR
				</button>
			</div>

			{showDeleteConfirmation && (
				<DeleteConfirmationModal
					ean={showDeleteConfirmation}
					onConfirm={handleConfirmDelete}
					onCancel={handleCancelDelete}
				/>
			)}

			<div className="overflow-x-auto bg-white rounded-xl shadow-lg">
				<table className="min-w-full divide-y divide-gray-200">
					<thead className="bg-orange-100">
						<tr>
							{[
								'Imagen',
								'EAN Producto',
								'Referencia',
								'Valor Unitario',
								'Acciones',
								'Usuario ID',
							].map((header) => (
								<th
									key={header}
									className="px-6 py-3 text-left text-xs font-semibold text-orange-800 uppercase tracking-wider"
								>
									{header}
								</th>
							))}
						</tr>
					</thead>
					<tbody className="divide-y divide-gray-100">
						{products.map((product) => (
							<tr
								key={product.id}
								className="hover:bg-amber-50 transition duration-150"
							>
								<td className="px-6 py-4 whitespace-nowrap w-24">
									<img
										src={
											product.imagen ||
											'https://placehold.co/80x80/cccccc/333333?text=N/A'
										}
										alt={`Producto ${product.referencia}`}
										className="w-16 h-16 object-cover rounded-md"
										onError={(e) => {
											e.target.onerror = null;
											e.target.src =
												'https://placehold.co/80x80/cccccc/333333?text=Error';
										}}
									/>
								</td>
								<td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
									{product.ean}
								</td>
								<td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">
									{product.referencia}
								</td>
								<td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700 font-semibold">
									{formatCurrency(product.valorUnitario)}
								</td>
								<td className="px-6 py-4 whitespace-nowrap text-sm font-medium space-x-2">
									<button
										onClick={() => onEdit(product)}
										className="text-blue-600 hover:text-blue-800 transition duration-150 font-medium p-2 rounded-lg hover:bg-blue-100"
									>
										Editar
									</button>
									<button
										onClick={() => handleDeleteClick(product.ean)}
										className="text-red-600 hover:text-red-800 transition duration-150 font-medium p-2 rounded-lg hover:bg-red-100"
									>
										Eliminar
									</button>
								</td>
								<td className="px-6 py-4 whitespace-nowrap text-xs text-gray-500">
									{product.usuarioId || 'N/A'}
								</td>
							</tr>
						))}
					</tbody>
				</table>
			</div>
		</div>
	);
};

// --- COMPONENTE DE PÁGINA DE PRODUCTO ---

const ProductPage = ({ onNavigate }) => {
	const { userId } = useApp();
	const { products, loading, error } = useProducts(!!userId);
	const [currentView, setCurrentView] = useState('Lista'); // 'Lista', 'Crear', 'Editar'
	const [productToEdit, setProductToEdit] = useState(null);
	const [statusMessage, setStatusMessage] = useState(null);
	const [messageType, setMessageType] = useState('success');

	const showMessage = (message, type) => {
		setStatusMessage(message);
		setMessageType(type);
		setTimeout(() => setStatusMessage(null), 4000);
	};

	const handleSave = async (productData) => {
		// La lógica de guardado está en el servicio, solo manejamos la navegación aquí.
		await saveProduct(productData, userId);
		setCurrentView('Lista');
		setProductToEdit(null); // Asegurar que se limpia
	};

	const handleEdit = (product) => {
		setProductToEdit(product);
		setCurrentView('Editar');
	};

	const handleDelete = async (ean) => {
		try {
			// 1. Eliminación en Firestore
			await deleteProduct(ean);
			// 2. onSnapshot de useProducts se encargará de actualizar el estado 'products'
			//    inmediatamente. Al eliminar la fila de la lista, ya no debería mostrar el rojo.
			showMessage('Producto eliminado con éxito.', 'success');
		} catch (error) {
			console.error('Error al eliminar el producto:', error);
			showMessage(
				'Error al eliminar el producto. Inténtelo de nuevo.',
				'error'
			);
		}
	};

	const renderContent = () => {
		switch (currentView) {
			case 'Lista':
				return (
					<ProductList
						products={products}
						loading={loading}
						error={error}
						onEdit={handleEdit}
						onDelete={handleDelete}
						onNavigate={setCurrentView}
					/>
				);
			case 'Crear Producto':
				return (
					<ProductForm
						productToEdit={null}
						onSave={handleSave}
						onCancel={() => setCurrentView('Lista')}
						showMessage={showMessage}
					/>
				);
			case 'Editar':
				return (
					<ProductForm
						productToEdit={productToEdit}
						onSave={handleSave}
						onCancel={() => setCurrentView('Lista')}
						showMessage={showMessage}
					/>
				);
			default:
				return (
					<div className="p-8 text-center text-gray-500">
						Página de {currentView} en construcción.
					</div>
				);
		}
	};

	const getTitle = () => {
		if (currentView === 'Editar' && productToEdit) {
			return `Editar Producto: ${productToEdit.referencia}`;
		}
		return currentView;
	};

	return (
		<div className="flex flex-col h-full">
			<Header title={getTitle()} />
			<div className="p-4">
				<StatusMessage
					message={statusMessage}
					type={messageType}
					onClose={() => setStatusMessage(null)}
				/>
			</div>
			<div className="flex-grow overflow-y-auto">{renderContent()}</div>
		</div>
	);
};

// --- COMPONENTE LOGIN (Mockeado para Auth Ready) ---

const LoginPage = ({ onLoginSuccess }) => {
	const { authReady, userId } = useApp();

	if (!authReady) {
		return (
			<div className="min-h-screen flex items-center justify-center bg-gray-900">
				<div className="text-center p-8 bg-gray-800 rounded-xl shadow-2xl text-white">
					<div className="animate-spin rounded-full h-12 w-12 border-b-4 border-teal-500 mx-auto mb-4"></div>
					<p className="text-xl">Conectando con Firebase...</p>
				</div>
			</div>
		);
	}

	// Si ya está autenticado (o anónimamente), simulamos la carga y pasamos
	if (userId) {
		setTimeout(onLoginSuccess, 100); // Pequeño delay para UX
		return (
			<div className="min-h-screen flex items-center justify-center bg-gray-900">
				<div className="text-center p-8 bg-gray-800 rounded-xl shadow-2xl text-white">
					<p className="text-xl">Usuario conectado: **{userId}**</p>
					<p className="mt-2 text-sm text-gray-400">
						Redirigiendo a la aplicación...
					</p>
				</div>
			</div>
		);
	}

	// Si por alguna razón no se pudo autenticar (solo debería pasar con errores)
	return (
		<div className="min-h-screen flex items-center justify-center bg-gray-100">
			<div className="p-10 bg-white rounded-xl shadow-2xl w-full max-w-sm text-center">
				<h1 className="text-3xl font-bold text-gray-800 mb-6">Toallas Lizzy</h1>
				<p className="text-red-500 font-semibold">
					Error de autenticación. Intente refrescar.
				</p>
				<p className="mt-4 text-sm text-gray-500">
					ID de la Aplicación: {appId}
				</p>
			</div>
		</div>
	);
};

// --- COMPONENTE PRINCIPAL (Ruteador) ---

const MainApp = () => {
	const [currentPage, setCurrentPage] = useState('Producto');

	const handleNavigate = (page) => {
		setCurrentPage(page);
	};

	const renderPage = () => {
		switch (currentPage) {
			case 'Producto':
				return <ProductPage onNavigate={handleNavigate} />;
			case 'Usuario':
			case 'Clientes':
			case 'Inventario':
			case 'Ventas':
			case 'Pedidos':
			case 'Compras':
			case 'Facturación':
			case 'Proveedores':
			case 'Reportes':
				return (
					<div className="p-8 text-center text-gray-600 flex-grow">
						<h2 className="text-3xl font-bold mb-4">{currentPage}</h2>
						<p>
							Módulo de **{currentPage}** en desarrollo. Navegue a **Producto**.
						</p>
					</div>
				);
			default:
				return (
					<div className="p-8 text-center text-gray-600 flex-grow">
						<h2 className="text-3xl font-bold mb-4">Página no encontrada</h2>
						<p>Use la barra lateral para navegar.</p>
					</div>
				);
		}
	};

	return (
		<div className="flex h-screen w-full bg-gray-100 p-4 font-sans antialiased">
			<Sidebar onNavigate={handleNavigate} />
			<main className="flex-grow flex flex-col bg-white rounded-r-xl shadow-2xl overflow-hidden">
				<div className="flex-grow overflow-y-auto">{renderPage()}</div>
			</main>
		</div>
	);
};

// Componente Raíz de la Aplicación
const App = () => {
	const [isLoggedIn, setIsLoggedIn] = useState(false);

	return (
		<FirebaseProvider>
			{isLoggedIn ? (
				<MainApp />
			) : (
				<LoginPage onLoginSuccess={() => setIsLoggedIn(true)} />
			)}
		</FirebaseProvider>
	);
};

export default App;
