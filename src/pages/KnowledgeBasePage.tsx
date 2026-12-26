import React, { useMemo, useState } from 'react';
import { BookOpen, Eye, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { db } from '../db/database';
import { useFinanceData } from '../db/hooks';
import { filesToInlineImages } from '../lib/imageFiles';
import { formatDateBR } from '../lib/format';
import { Modal } from '../components/Modal';
import type { InlineImage, KnowledgeArticle } from '../types/finance';

const CAT_LABELS: Record<KnowledgeArticle['category'], string> = {
  sop: 'POP / Processo',
  faq: 'FAQ Suporte',
  implantacao: 'Implantação',
  suporte: 'Guia Técnico'
};

export function KnowledgeBasePage() {
  const { knowledgeArticles } = useFinanceData();
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | KnowledgeArticle['category']>('all');
  const [readingArticle, setReadingArticle] = useState<KnowledgeArticle | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<KnowledgeArticle['category']>('sop');
  const [content, setContent] = useState('');
  const [images, setImages] = useState<InlineImage[]>([]);

  const filtered = useMemo(() => {
    return knowledgeArticles.filter((a) => {
      if (catFilter !== 'all' && a.category !== catFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        if (!a.title.toLowerCase().includes(q) && !a.content.toLowerCase().includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [knowledgeArticles, catFilter, search]);

  const openReader = async (art: KnowledgeArticle) => {
    setReadingArticle(art);
    await db.knowledgeArticles.update(art.id, {
      viewCount: (art.viewCount || 0) + 1,
      lastViewedAt: new Date().toISOString()
    });
  };

  const openEdit = (art: KnowledgeArticle) => {
    setEditingId(art.id);
    setTitle(art.title);
    setCategory(art.category);
    setContent(art.content);
    setImages(art.images || []);
    setReadingArticle(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    const now = new Date().toISOString();
    if (editingId) {
      await db.knowledgeArticles.update(editingId, {
        title: title.trim(),
        category,
        content: content.trim(),
        images,
        updatedAt: now
      });
    } else {
      await db.knowledgeArticles.put({
        id: crypto.randomUUID(),
        title: title.trim(),
        category,
        content: content.trim(),
        images,
        createdAt: now,
        updatedAt: now
      });
    }
    setModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-52">
            <Search className="w-4 h-4 text-muted-theme absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Buscar POP, FAQ ou procedimento..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full surface-elevated rounded-xl pl-9 pr-3 py-2 text-base text-primary-theme"
            />
          </div>
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value as 'all' | KnowledgeArticle['category'])}
            className="surface-elevated rounded-xl px-3 py-2 text-base text-primary-theme"
          >
            <option value="all">Todas categorias</option>
            {Object.entries(CAT_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingId(null);
            setTitle('');
            setCategory('sop');
            setContent('');
            setImages([]);
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-base px-4 py-2.5"
        >
          <Plus className="w-4 h-4" />
          Novo POP / Artigo
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="surface-card rounded-2xl p-8 text-center text-secondary-theme">
          <BookOpen className="w-8 h-8 mx-auto mb-2 text-muted-theme" />
          Nenhum procedimento ou FAQ encontrado.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((art) => (
            <div key={art.id} className="surface-card rounded-2xl p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => void openReader(art)}
                  className="text-left hover:text-cyan-400 transition-colors"
                >
                  <span className="text-cyan-400 font-semibold uppercase">
                    {CAT_LABELS[art.category]}
                  </span>
                  <h4 className="text-lg font-bold text-primary-theme">{art.title}</h4>
                </button>
                <div className="flex gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => void openReader(art)}
                    title="Ler POP / FAQ"
                    className="p-1.5 text-emerald-400"
                  >
                    <Eye className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(art)}
                    title="Editar"
                    className="p-1.5 text-cyan-400"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void db.knowledgeArticles.delete(art.id)}
                    title="Excluir"
                    className="p-1.5 text-rose-400"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <p className="text-secondary-theme whitespace-pre-line line-clamp-3">{art.content}</p>
              <div className="flex items-center justify-between text-muted-theme">
                <span>
                  Atualizado em {formatDateBR(art.updatedAt)} • {art.viewCount || 0} leitura(s)
                </span>
                {art.images && art.images.length > 0 && (
                  <span>{art.images.length} imagem(ns)</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modo Leitura (sem editar) */}
      <Modal
        open={Boolean(readingArticle)}
        onClose={() => setReadingArticle(null)}
        title={readingArticle?.title || ''}
        subtitle={readingArticle ? CAT_LABELS[readingArticle.category] : undefined}
        maxWidthClass="max-w-3xl"
      >
        {readingArticle && (
          <div className="space-y-5 text-base">
            <div className="surface-elevated rounded-xl p-5 leading-relaxed text-primary-theme whitespace-pre-line">
              {readingArticle.content}
            </div>

            {readingArticle.images && readingArticle.images.length > 0 && (
              <div className="space-y-3">
                <h5 className="font-semibold text-secondary-theme">Imagens / Prints de Apoio</h5>
                <div className="grid grid-cols-1 gap-4">
                  {readingArticle.images.map((img) => (
                    <a
                      key={img.id}
                      href={img.dataUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="block rounded-xl overflow-hidden border border-theme"
                    >
                      <img src={img.dataUrl} alt={img.name} className="w-full max-h-96 object-contain bg-slate-950" />
                    </a>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-between items-center pt-2">
              <span className="text-muted-theme">
                Atualizado em {formatDateBR(readingArticle.updatedAt)}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => openEdit(readingArticle)}
                  className="px-4 py-2 rounded-xl surface-elevated text-cyan-400 font-semibold"
                >
                  Editar
                </button>
                <button
                  type="button"
                  onClick={() => setReadingArticle(null)}
                  className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
                >
                  Fechar Leitura
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal Criar / Editar */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Editar POP / Artigo' : 'Novo POP / FAQ'}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4 text-base">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-secondary-theme mb-1">Título</label>
              <input
                required
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Categoria</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as KnowledgeArticle['category'])}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                {Object.entries(CAT_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-secondary-theme mb-1">Passo a passo / Conteúdo</label>
            <textarea
              required
              rows={6}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
          </div>
          <div>
            <label className="block text-secondary-theme mb-1">Imagens / Capturas de Tela</label>
            <input
              type="file"
              accept="image/*"
              multiple
              onChange={async (e) => {
                if (!e.target.files) return;
                const added = await filesToInlineImages(e.target.files);
                setImages((prev) => [...prev, ...added]);
              }}
              className="w-full text-secondary-theme file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-slate-800 file:text-primary-theme"
            />
            {images.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-2">
                {images.map((img) => (
                  <div key={img.id} className="relative">
                    <img
                      src={img.dataUrl}
                      alt={img.name}
                      className="w-20 h-20 object-cover rounded-lg border border-theme"
                    />
                    <button
                      type="button"
                      onClick={() => setImages((prev) => prev.filter((x) => x.id !== img.id))}
                      className="absolute -top-1.5 -right-1.5 bg-rose-500 text-white rounded-full w-5 h-5 text-xs flex items-center justify-center"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl surface-elevated text-secondary-theme"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
            >
              Salvar
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
