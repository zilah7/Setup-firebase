import { onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, updateProfile, signOut, User } from 'firebase/auth';
import { collection, query, where, onSnapshot, addDoc, updateDoc, deleteDoc, doc, orderBy, DocumentData } from 'firebase/firestore';
import { auth, db } from './firebase';
import { summarizeNote, suggestTags } from './geminiService';

interface Note {
  id: string;
  title: string;
  content: string;
  userId: string;
  updatedAt: number;
  createdAt: number;
  color: string;
  tags: string[];
  aiSummary: string;
}

interface AppState {
  user: User | null;
  notes: Note[];
  loading: boolean;
  isEditorOpen: boolean;
  editingNote: Partial<Note> | null;
  searchQuery: string;
  authMode: 'login' | 'signup';
  selectedColor: string;
}

const state: AppState = {
  user: null,
  notes: [],
  loading: true,
  isEditorOpen: false,
  editingNote: null,
  searchQuery: '',
  authMode: 'login',
  selectedColor: '#6366f1'
};

const NOTE_COLORS = ['#6366f1', '#a855f7', '#ec4899', '#f43f5e', '#eab308', '#22c55e', '#06b6d4'];

function render() {
  const root = document.getElementById('root');
  if (!root) return;

  if (state.loading) {
    root.innerHTML = `<div class="h-screen flex flex-col items-center justify-center space-y-4">
      <div class="w-16 h-16 border-4 border-indigo-500/20 border-t-indigo-500 rounded-full animate-spin"></div>
      <p class="text-indigo-400 font-bold tracking-widest animate-pulse">LOADING FIREGENIUS</p>
    </div>`;
    return;
  }

  if (!state.user) {
    root.innerHTML = renderAuthView();
    attachAuthListeners();
  } else {
    root.innerHTML = renderDashboardView();
    attachDashboardListeners();
    if (state.isEditorOpen) {
      const modalContainer = document.createElement('div');
      modalContainer.id = 'modal-container';
      modalContainer.innerHTML = renderEditorModal();
      root.appendChild(modalContainer);
      attachEditorListeners();
    }
  }
}

function renderAuthView() {
  const isLogin = state.authMode === 'login';
  return `<div class="min-h-screen flex items-center justify-center p-6 animate-fade">
    <div class="max-w-md w-full glass p-10 rounded-[2.5rem] relative shadow-2xl">
      <div class="text-center mb-10">
        <div class="w-20 h-20 bg-gradient-to-tr from-indigo-600 to-purple-500 rounded-3xl flex items-center justify-center mx-auto mb-6 rotate-12">
          <i class="fas fa-bolt text-3xl text-white"></i>
        </div>
        <h2 class="text-4xl font-black text-white">${isLogin ? 'Sign In' : 'Join Us'}</h2>
        <p class="text-slate-400 mt-2 text-sm">${isLogin ? 'Welcome back to your vault' : 'Start your creative journey'}</p>
      </div>
      <form id="auth-form" class="space-y-4">
        ${!isLogin ? `<input type="text" id="auth-name" placeholder="Full Name" class="w-full p-4 bg-slate-900/50 border border-slate-800 rounded-2xl text-white outline-none focus:ring-2 focus:ring-indigo-500 transition-all" required>` : ''}
        <input type="email" id="auth-email" placeholder="Email Address" class="w-full p-4 bg-slate-900/50 border border-slate-800 rounded-2xl text-white outline-none focus:ring-2 focus:ring-indigo-500 transition-all" required>
        <input type="password" id="auth-password" placeholder="Password" class="w-full p-4 bg-slate-900/50 border border-slate-800 rounded-2xl text-white outline-none focus:ring-2 focus:ring-indigo-500 transition-all" required>
        <button type="submit" class="w-full py-4 bg-indigo-600 hover:bg-indigo-500 text-white rounded-2xl font-black mt-4 uppercase tracking-widest transition-all shadow-lg shadow-indigo-600/20">
          ${isLogin ? 'Enter Vault' : 'Create Account'}
        </button>
      </form>
      <button id="toggle-auth" class="w-full mt-6 text-slate-500 text-[10px] font-bold hover:text-indigo-400 uppercase tracking-widest transition-colors">
        ${isLogin ? "Don't have an account? Sign Up" : "Already registered? Sign In"}
      </button>
    </div>
  </div>`;
}

function renderDashboardView() {
  const filtered = state.notes.filter(n => 
    (n.title || '').toLowerCase().includes(state.searchQuery.toLowerCase()) || 
    (n.content || '').toLowerCase().includes(state.searchQuery.toLowerCase())
  );

  return `<div class="flex flex-col h-screen overflow-hidden animate-fade">
    <header class="p-6 lg:px-12 glass border-b border-slate-800 flex justify-between items-center z-10">
      <div class="flex items-center gap-4">
        <div class="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center"><i class="fas fa-bolt text-white text-sm"></i></div>
        <h1 class="text-xl font-black text-white tracking-tight">FireGenius</h1>
      </div>
      <div class="flex-1 max-w-xl mx-8 relative hidden md:block">
        <input type="text" id="search-input" placeholder="Search your mind..." class="w-full pl-10 pr-4 py-2.5 bg-slate-900/50 border border-slate-800 rounded-xl text-sm outline-none focus:ring-2 focus:ring-indigo-500 transition-all" value="${state.searchQuery}">
        <i class="fas fa-search absolute left-4 top-1/2 -translate-y-1/2 text-slate-600 text-xs"></i>
      </div>
      <div class="flex items-center gap-3">
        <button id="new-note-btn" class="bg-indigo-600 hover:bg-indigo-500 text-white px-5 py-2.5 rounded-xl font-bold text-[10px] tracking-widest transition-all">NEW NOTE</button>
        <button id="logout-btn" class="w-10 h-10 rounded-xl border border-slate-800 text-slate-500 hover:text-red-400 hover:border-red-400/30 transition-all flex items-center justify-center"><i class="fas fa-power-off text-xs"></i></button>
      </div>
    </header>
    
    <main class="flex-1 overflow-y-auto p-6 lg:p-12 scrollbar-hide">
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
        ${filtered.map(n => `
          <div data-note-id="${n.id}" class="note-card-trigger note-card glass p-6 rounded-3xl border-l-4 flex flex-col h-72" style="border-left-color: ${n.color || '#6366f1'}">
            <h3 class="font-bold text-lg mb-2 text-white line-clamp-1">${n.title || 'Untitled'}</h3>
            <p class="text-slate-400 text-xs leading-relaxed line-clamp-5 mb-4">${n.content || '<span class="italic opacity-50 text-[10px]">No content yet...</span>'}</p>
            <div class="mt-auto pt-4 flex justify-between items-center border-t border-white/5">
               <span class="text-[9px] font-bold text-slate-600 uppercase tracking-widest">${new Date(n.updatedAt).toLocaleDateString()}</span>
               <div class="flex gap-1">
                 ${(n.tags || []).slice(0, 2).map(t => `<span class="bg-indigo-500/10 text-indigo-400 px-2 py-0.5 rounded text-[8px] font-black uppercase">#${t}</span>`).join('')}
               </div>
            </div>
          </div>
        `).join('')}
        ${filtered.length === 0 ? `
          <div class="col-span-full py-40 flex flex-col items-center justify-center text-slate-700 opacity-50">
            <i class="fas fa-folder-open text-5xl mb-4"></i>
            <p class="text-sm font-bold uppercase tracking-widest">Your vault is empty</p>
          </div>` : ''}
      </div>
    </main>
  </div>`;
}

function renderEditorModal() {
  const n = state.editingNote || { title: '', content: '', tags: [], color: state.selectedColor, aiSummary: '' };
  return `<div id="editor-overlay" class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 backdrop-blur-md p-4 animate-fade">
    <div class="glass w-full max-w-5xl h-[85vh] rounded-[3rem] flex flex-col overflow-hidden shadow-2xl border border-white/10">
      <div class="p-6 border-b border-slate-800 flex justify-between items-center bg-slate-900/40">
        <button id="close-editor" class="text-slate-500 hover:text-white font-black text-[10px] uppercase tracking-tighter transition-colors flex items-center"><i class="fas fa-arrow-left mr-2"></i> Back</button>
        <div class="flex gap-2">
          ${NOTE_COLORS.map(c => `<button data-color="${c}" class="color-swatch w-6 h-6 rounded-full border-2 transition-transform hover:scale-110 ${state.selectedColor === c ? 'border-white' : 'border-transparent'}" style="background: ${c}"></button>`).join('')}
        </div>
        <div class="flex gap-2">
           <button id="ai-enhance-btn" class="bg-indigo-600/10 text-indigo-400 border border-indigo-600/20 px-5 py-2.5 rounded-xl text-[10px] font-black hover:bg-indigo-600 hover:text-white transition-all flex items-center gap-2">
             <i class="fas fa-magic"></i> AI ENHANCE
           </button>
           <button id="save-note-btn" class="bg-white text-slate-950 px-8 py-2.5 rounded-xl text-[10px] font-black hover:bg-indigo-50 transition-all">SAVE</button>
        </div>
      </div>
      <div class="flex-1 flex overflow-hidden">
        <div class="flex-1 p-8 lg:p-14 overflow-y-auto scrollbar-hide">
          <input id="edit-title" type="text" placeholder="Note Title..." class="w-full bg-transparent text-5xl font-black outline-none mb-8 text-white border-none placeholder:text-slate-800" value="${n.title || ''}">
          <textarea id="edit-content" placeholder="Start typing your brilliance..." class="w-full bg-transparent outline-none resize-none h-full text-lg leading-relaxed text-slate-300 border-none placeholder:text-slate-800">${n.content || ''}</textarea>
        </div>
        <aside class="w-72 border-l border-slate-800/50 bg-slate-900/20 p-8 hidden lg:flex flex-col">
          <div class="mb-8">
            <p class="text-[10px] font-black text-indigo-400 uppercase tracking-widest mb-4">AI Insight</p>
            <div id="ai-summary-area" class="text-xs text-slate-400 leading-relaxed italic bg-indigo-500/5 p-5 rounded-2xl border border-indigo-500/10 min-h-[100px]">
              ${n.aiSummary || 'Capture your thoughts first, then use AI Enhance to generate a summary.'}
            </div>
          </div>
          <div class="mb-8">
            <p class="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-4">Meta Tags</p>
            <div class="flex flex-wrap gap-2">
              ${(n.tags || []).map(t => `<span class="bg-slate-800 text-slate-300 px-3 py-1 rounded-lg text-[10px] font-bold">#${t}</span>`).join('')}
              ${(n.tags || []).length === 0 ? '<span class="text-[10px] text-slate-700 font-medium">No tags assigned.</span>' : ''}
            </div>
          </div>
          <button id="delete-note-btn" class="mt-auto text-[10px] text-red-500 font-black uppercase hover:bg-red-500/10 py-4 rounded-2xl border border-red-500/20 transition-all">Delete Note</button>
        </aside>
      </div>
    </div>
  </div>`;
}

// Event Listeners attaching logic
function attachAuthListeners() {
  document.getElementById('auth-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = (document.getElementById('auth-email') as HTMLInputElement).value;
    const pass = (document.getElementById('auth-password') as HTMLInputElement).value;
    try {
      if (state.authMode === 'signup') {
        const name = (document.getElementById('auth-name') as HTMLInputElement).value;
        const res = await createUserWithEmailAndPassword(auth, email, pass);
        await updateProfile(res.user, { displayName: name });
      } else {
        await signInWithEmailAndPassword(auth, email, pass);
      }
    } catch (err: any) { alert(err.message); }
  });
  document.getElementById('toggle-auth')?.addEventListener('click', () => {
    state.authMode = state.authMode === 'login' ? 'signup' : 'login';
    render();
  });
}

function attachDashboardListeners() {
  document.getElementById('logout-btn')?.addEventListener('click', () => signOut(auth));
  document.getElementById('new-note-btn')?.addEventListener('click', () => { 
    state.editingNote = null; 
    state.isEditorOpen = true; 
    state.selectedColor = '#6366f1';
    render(); 
  });
  document.getElementById('search-input')?.addEventListener('input', (e: any) => { 
    state.searchQuery = e.target.value; 
    render(); 
  });
  document.querySelectorAll('.note-card-trigger').forEach(el => {
    el.addEventListener('click', () => {
      const id = el.getAttribute('data-note-id');
      if (id) {
        const note = state.notes.find(n => n.id === id);
        if (note) {
          state.editingNote = { ...note };
          state.selectedColor = note.color;
          state.isEditorOpen = true;
          render();
        }
      }
    });
  });
}

function attachEditorListeners() {
  document.getElementById('close-editor')?.addEventListener('click', () => { 
    state.isEditorOpen = false; 
    render(); 
  });
  
  document.querySelectorAll('.color-swatch').forEach(el => {
    el.addEventListener('click', () => {
      const color = el.getAttribute('data-color');
      if (color) {
        state.selectedColor = color;
        if (state.editingNote) state.editingNote.color = color;
        render();
      }
    });
  });

  document.getElementById('save-note-btn')?.addEventListener('click', async () => {
    const title = (document.getElementById('edit-title') as HTMLInputElement).value;
    const content = (document.getElementById('edit-content') as HTMLTextAreaElement).value;
    if (!state.user) return;

    const data: Partial<Note> = { 
      title, 
      content, 
      userId: state.user.uid, 
      updatedAt: Date.now(), 
      color: state.selectedColor,
      tags: state.editingNote?.tags || [],
      aiSummary: state.editingNote?.aiSummary || ''
    };
    
    try {
        if (state.editingNote?.id) {
            await updateDoc(doc(db, 'notes', state.editingNote.id), data as any);
        } else {
            await addDoc(collection(db, 'notes'), { ...data, createdAt: Date.now() });
        }
        state.isEditorOpen = false;
        render();
    } catch (e) { 
        console.error("Save Error:", e);
        alert("Action Denied. Check your Firebase permissions."); 
    }
  });

  document.getElementById('ai-enhance-btn')?.addEventListener('click', async () => {
    const title = (document.getElementById('edit-title') as HTMLInputElement).value;
    const content = (document.getElementById('edit-content') as HTMLTextAreaElement).value;
    if (!content) return alert("Write some content first!");
    
    const btn = document.getElementById('ai-enhance-btn') as HTMLButtonElement;
    btn.disabled = true; 
    btn.innerHTML = '<i class="fas fa-spinner animate-spin"></i> THINKING...';
    
    try {
      const [summary, tags] = await Promise.all([summarizeNote(title, content), suggestTags(content)]);
      if (!state.editingNote) state.editingNote = { title, content, color: state.selectedColor };
      state.editingNote.aiSummary = summary;
      state.editingNote.tags = tags;
      render();
    } catch (e: any) { alert("AI Error: " + e.message); }
    finally { 
      btn.disabled = false; 
      btn.innerHTML = '<i class="fas fa-magic"></i> AI ENHANCE'; 
    }
  });

  document.getElementById('delete-note-btn')?.addEventListener('click', async () => {
    if (state.editingNote?.id && confirm('Are you sure you want to delete this note?')) {
      await deleteDoc(doc(db, 'notes', state.editingNote.id));
      state.isEditorOpen = false;
      render();
    }
  });
}

// Firebase Auth Observer
onAuthStateChanged(auth, (user) => {
  state.user = user;
  state.loading = false;
  if (user) {
    const q = query(collection(db, 'notes'), where('userId', '==', user.uid), orderBy('updatedAt', 'desc'));
    onSnapshot(q, (snap) => {
      state.notes = snap.docs.map(d => ({ id: d.id, ...d.data() } as Note));
      render();
    }, (error) => {
        console.error("Firestore Snapshot Error:", error);
        render();
    });
  } else { 
    state.notes = [];
    render(); 
  }
});

// Initial Render
render();
