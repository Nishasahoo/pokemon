import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Plus, X, Menu } from 'lucide-react';
import { useInfiniteQuery, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import './index.css';

// react Query client setup 
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // data considered fresh for 5 mins
      cacheTime: 1000 * 60 * 10 // cached for 10 mins
    }
  }
});


const fetchPokemonList = async ({ pageParam = 0 }) => {
  const limit = 6;
  const response = await fetch(`https://pokeapi.co/api/v2/pokemon?limit=${limit}&offset=${pageParam}`);
  if (!response.ok) throw new Error('Failed to fetch Pokémon list');
  return response.json();
};

// fetches full details for a specific pokemon
const fetchPokemonDetails = async (url) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Failed to fetch Pokémon details');
  const data = await response.json();

  return {
    id: data.id,
    name: data.name,
    image: data.sprites.other.home.front_default || data.sprites.front_default,
    types: data.types.map(t => t.type.name),
    stats: {
      hp: data.stats.find(stat => stat.stat.name === 'hp')?.base_stat || 0,
      attack: data.stats.find(stat => stat.stat.name === 'attack')?.base_stat || 0,
      defense: data.stats.find(stat => stat.stat.name === 'defense')?.base_stat || 0
    }
  };
};

const PokemonApp = () => {
  const [collection, setCollection] = useState([]);
  const [activeTab, setActiveTab] = useState('discover');
  const [draggedIndex, setDraggedIndex] = useState(null);
  const [dragOverIndex, setDragOverIndex] = useState(null);
  const observer = useRef();

  // load collection and active tab from localStorage
  useEffect(() => {
    const savedCollection = localStorage.getItem('pokemonCollection');
    const savedTab = localStorage.getItem('pokemonActiveTab');
    if (savedCollection) {
      try {
        const parsed = JSON.parse(savedCollection);
        if (Array.isArray(parsed)) setCollection(parsed);
      } catch (e) {
        console.error('Error loading saved collection:', e);
      }
    }
    if (savedTab) setActiveTab(savedTab);
  }, []);

  // persist active tab to localStorage
  useEffect(() => {
    localStorage.setItem('pokemonActiveTab', activeTab);
  }, [activeTab]);

  // infinite query to fetch  pages
  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
    isError,
    error
  } = useInfiniteQuery({
    queryKey: ['pokemon'],
    queryFn: fetchPokemonList,
    getNextPageParam: (lastPage) => {
      if (lastPage.next) {
        const url = new URL(lastPage.next);
        return parseInt(url.searchParams.get('offset'));
      }
      return undefined;
    }
  });

  const [pokemonWithDetails, setPokemonWithDetails] = useState([]);
  const [loadingDetails, setLoadingDetails] = useState(false);

  // load  details whenever new page data arrives
  useEffect(() => {
    if (!data?.pages) return;
    const loadDetails = async () => {
      setLoadingDetails(true);
      try {
        const allPokemon = data.pages.flatMap(page => page.results);
        const existingIds = new Set(pokemonWithDetails.map(p => p.id));
        const newPokemon = allPokemon.filter(p => {
          const id = parseInt(p.url.split('/').slice(-2, -1)[0]);
          return !existingIds.has(id);
        });
        const details = await Promise.all(newPokemon.map(p => fetchPokemonDetails(p.url)));
        const combined = [...pokemonWithDetails, ...details];
        const unique = Array.from(new Map(combined.map(p => [p.id, p])).values());
        setPokemonWithDetails(unique.sort((a, b) => a.id - b.id));
      } catch (err) {
        console.error('Error fetching Pokémon details:', err);
      }
      setLoadingDetails(false);
    };
    loadDetails();
  }, [data]);

  // infinite scroll observer logic
  const lastPokemonElementRef = useCallback(node => {
    if (isLoading || isFetchingNextPage || loadingDetails) return;
    if (observer.current) observer.current.disconnect();
    observer.current = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting && hasNextPage) fetchNextPage();
    });
    if (node) observer.current.observe(node);
  }, [isLoading, isFetchingNextPage, loadingDetails, hasNextPage, fetchNextPage]);


  const addToCollection = (pokemon) => {
    if (!collection.some(p => p.id === pokemon.id)) {
      const updated = [...collection, pokemon];
      setCollection(updated);
      localStorage.setItem('pokemonCollection', JSON.stringify(updated));
    }
  };

  const removeFromCollection = (id) => {
    const updated = collection.filter(p => p.id !== id);
    setCollection(updated);
    localStorage.setItem('pokemonCollection', JSON.stringify(updated));
  };

  // drag and Drop logic
  const handleDragStart = (e, index) => {
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e) => e.preventDefault();

  const handleDragEnter = (e, index) => {
    e.preventDefault();
    if (index !== draggedIndex) setDragOverIndex(index);
  };

  const handleDragLeave = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const { clientX, clientY } = e;
    if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) {
      setDragOverIndex(null);
    }
  };

  const handleDrop = (e, index) => {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === index) return;
    const updated = [...collection];
    const dragged = updated.splice(draggedIndex, 1)[0];
    const insertAt = draggedIndex < index ? index - 1 : index;
    updated.splice(insertAt, 0, dragged);
    setCollection(updated);
    localStorage.setItem('pokemonCollection', JSON.stringify(updated));
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  // pokemon type badge color map
  const getTypeColor = (type) => {
    const colors = {
      fire: '#FF6B6B', water: '#4ECDC4', grass: '#95E1A3', electric: '#FFE66D',
      psychic: '#FF8CC8', ice: '#87CEEB', dragon: '#7C4DFF', dark: '#5D4E75',
      fairy: '#FFB3E6', normal: '#D4B8A6', fighting: '#D32F2F', poison: '#9C27B0',
      ground: '#8D6E63', flying: '#3F51B5', bug: '#689F38', rock: '#795548',
      ghost: '#673AB7', steel: '#607D8B'
    };
    return colors[type] || '#757575';
  };

  // Reusable pokemon Card Component
  const PokemonCard = ({ pokemon, isInCollection, onAdd, onRemove, isDraggable, dragIndex }) => {
    const isDragging = draggedIndex === dragIndex;
    const isDragOver = dragOverIndex === dragIndex;

    return (
      <div
        className={`pokemon-card ${isDragOver ? 'drag-over' : ''} ${isDragging ? 'dragging' : ''}`}
        draggable={isDraggable}
        onDragStart={isDraggable ? (e) => handleDragStart(e, dragIndex) : undefined}
        onDragEnd={isDraggable ? handleDragEnd : undefined}
        onDragOver={isDraggable ? handleDragOver : undefined}
        onDragEnter={isDraggable ? (e) => handleDragEnter(e, dragIndex) : undefined}
        onDragLeave={isDraggable ? handleDragLeave : undefined}
        onDrop={isDraggable ? (e) => handleDrop(e, dragIndex) : undefined}
        style={{
          cursor: isDraggable ? (isDragging ? 'grabbing' : 'grab') : 'default',
          opacity: isDragging ? 0.5 : 1,
          transform: isDragging ? 'scale(1.05) rotate(3deg)' : isDragOver ? 'scale(1.02)' : 'scale(1)',
          transition: 'all 0.2s ease',
          border: isDragging ? '3px dashed #FF9800' : isDragOver ? '3px dashed #4CAF50' : 'none'
        }}
      >
        <div className="card-content">
          {isDraggable && (
            <div className="drag-index">{dragIndex + 1}</div>
          )}
          <button
            className={`action-button ${isInCollection ? 'remove-button' : 'add-button'}`}
            onClick={() => isInCollection ? onRemove(pokemon.id) : onAdd(pokemon)}
            aria-label={isInCollection ? `Remove ${pokemon.name}` : `Add ${pokemon.name}`}
          >
            {isInCollection ? <X size={16} /> : <Plus size={16} />}
          </button>
          <div className="pokemon-image-container">
            <img
              src={pokemon.image}
              alt={pokemon.name}
              className="pokemon-image"
              onError={(e) => {
                e.target.src = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${pokemon.id}.png`;
              }}
            />
          </div>
          <h3 className="pokemon-name">{pokemon.name}</h3>
          <div className="pokemon-types">
            {pokemon.types.map((type, idx) => (
              <span key={idx} className="type-badge" style={{ backgroundColor: getTypeColor(type) }}>{type}</span>
            ))}
          </div>
          <div className="pokemon-stats">
            <div className="stat-item"><div className="stat-value hp">{pokemon.stats.hp}</div><div className="stat-label">HP</div></div>
            <div className="stat-item"><div className="stat-value attack">{pokemon.stats.attack}</div><div className="stat-label">Attack</div></div>
            <div className="stat-item"><div className="stat-value defense">{pokemon.stats.defense}</div><div className="stat-label">Defense</div></div>
          </div>
        </div>
      </div>
    );
  };

  // error fallback UI
  if (isError) {
    return (
      <div className="app-container">
        <div className="error-state">
          <h2>Error loading data</h2>
          <p>{error?.message}</p>
          <button onClick={() => window.location.reload()}>Retry</button>
        </div>
      </div>
    );
  }

  return (
    <div className="app-container">
      <div className="app-header">
        <div className="header-content">
          <div className="app-logo">
            <div className="logo-icon"><span>🔥</span></div>
            <h1 className="app-title">Pokemon Collection App</h1>
          </div>
          <p className="app-subtitle">Discover, collect, and organize your favorite Pokemon!</p>
        </div>
      </div>

      <div className="main-content">
        <div className="navigation">
          <button onClick={() => setActiveTab('discover')} className={`nav-button ${activeTab === 'discover' ? 'nav-button-active' : ''}`}>Discover Pokemon</button>
          <button onClick={() => setActiveTab('collection')} className={`nav-button ${activeTab === 'collection' ? 'nav-button-active' : ''}`}>My Collection ({collection.length})</button>
        </div>

        {/* discover Tab */}
        {activeTab === 'discover' ? (
          <>
            <div className="pokemon-grid">
              {pokemonWithDetails.map((p, i) => (
                <div key={p.id} ref={i === pokemonWithDetails.length - 1 ? lastPokemonElementRef : null}>
                  <PokemonCard
                    pokemon={p}
                    isInCollection={collection.some(x => x.id === p.id)}
                    onAdd={addToCollection}
                    onRemove={removeFromCollection}
                  />
                </div>
              ))}
            </div>
            {(isLoading || isFetchingNextPage || loadingDetails) && (
              <div className="loading-container"><div className="loading-spinner"></div>Loading...</div>
            )}
            {!hasNextPage && pokemonWithDetails.length > 0 && (
              <div className="end-message"><p>You've discovered all Pokemon! 🎉</p></div>
            )}
          </>
        ) : (
          // collection Tab
          <>
            {collection.length === 0 ? (
              <div className="empty-state">
                <div className="empty-state-icon"><Menu size={32} /></div>
                <h3>No Pokémon in your collection yet</h3>
                <p>Start discovering and adding some!</p>
                <button onClick={() => setActiveTab('discover')}>Discover Pokémon</button>
              </div>
            ) : (
              <>
                <h2>My Pokémon Collection</h2>
                <p className="collection-subtitle">Drag and drop to reorder your Pokémon!</p>
                <div className="pokemon-grid">
                  {collection.map((pokemon, index) => (
                    <PokemonCard
                      key={`collection-${pokemon.id}`}
                      pokemon={pokemon}
                      isInCollection
                      onRemove={removeFromCollection}
                      isDraggable
                      dragIndex={index}
                    />
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
};


const App = () => (
  <QueryClientProvider client={queryClient}>
    <PokemonApp />
  </QueryClientProvider>
);

export default App;
