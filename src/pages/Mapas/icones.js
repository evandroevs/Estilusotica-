/** Ícones que podem ir num nó do mapa. As palavras ajudam a busca. */
import {
  Lightbulb, Star, Heart, Flag, Target, Rocket, Zap, Flame, Trophy, Check, X, AlertTriangle, HelpCircle, Info,
  Calendar, Clock, MapPin, Home, Building2, Store, ShoppingCart, ShoppingBag, CreditCard, DollarSign, PiggyBank,
  TrendingUp, BarChart3, PieChart, LineChart, Megaphone, Mail, MessageCircle, Phone, Send, Users, User, UserPlus,
  Smile, ThumbsUp, Eye, Search, Camera, Image, Video, Play, Music, Mic, PenLine, FileText, Folder, Link2, Globe,
  Smartphone, Monitor, Code2, Cpu, Database, Cloud, Lock, Key, Shield, Settings, Wrench, Package, Truck, Gift, Tag,
  Percent, Sparkles, Palette, Brush, BookOpen, GraduationCap, Briefcase, Handshake, Leaf, Sun, Moon, Instagram,
  Facebook, Youtube, Hash, AtSign, Bell, Bookmark, Crown, Gem, Award, Glasses, Stethoscope, HeartPulse, Utensils,
  Coffee, Plane, Car,
} from "lucide-react";

export const ICONES = {
  lampada: [Lightbulb, "ideia luz insight"], estrela: [Star, "favorito destaque"], coracao: [Heart, "amor gostar"],
  bandeira: [Flag, "meta marco"], alvo: [Target, "objetivo foco meta"], foguete: [Rocket, "lancamento crescer"],
  raio: [Zap, "rapido energia"], fogo: [Flame, "quente tendencia"], trofeu: [Trophy, "vitoria premio melhor"],
  feito: [Check, "ok certo concluido"], nao: [X, "erro cancelar errado"], alerta: [AlertTriangle, "atencao risco cuidado"],
  duvida: [HelpCircle, "pergunta"], info: [Info, "informacao nota"], calendario: [Calendar, "data agenda"],
  relogio: [Clock, "tempo prazo hora"], local: [MapPin, "endereco mapa loja"], casa: [Home, "inicio"],
  empresa: [Building2, "predio negocio"], loja: [Store, "ponto venda"], carrinho: [ShoppingCart, "compra venda ecommerce"],
  sacola: [ShoppingBag, "compra produto"], cartao: [CreditCard, "pagamento"], dinheiro: [DollarSign, "preco valor receita"],
  cofre: [PiggyBank, "economia orcamento"], crescimento: [TrendingUp, "subir resultado alta"], barras: [BarChart3, "grafico metrica dados"],
  pizza: [PieChart, "grafico fatia"], linha: [LineChart, "grafico tendencia"], megafone: [Megaphone, "anuncio campanha marketing divulgar"],
  email: [Mail, "mensagem carta"], conversa: [MessageCircle, "whatsapp chat mensagem"], telefone: [Phone, "ligar contato"],
  enviar: [Send, "mandar disparo"], pessoas: [Users, "publico equipe time clientes"], pessoa: [User, "cliente persona"],
  novo_cliente: [UserPlus, "lead cadastro"], sorriso: [Smile, "feliz satisfacao"], curtir: [ThumbsUp, "like aprovar"],
  olho: [Eye, "ver alcance visualizacao"], busca: [Search, "pesquisa google seo"], camera: [Camera, "foto"],
  imagem: [Image, "arte criativo foto"], video: [Video, "filme reels"], play: [Play, "assistir video"],
  musica: [Music, "som audio"], microfone: [Mic, "podcast voz"], caneta: [PenLine, "escrever copy texto"],
  documento: [FileText, "arquivo relatorio texto"], pasta: [Folder, "arquivos"], link: [Link2, "url site"],
  mundo: [Globe, "site internet web"], celular: [Smartphone, "mobile app"], tela: [Monitor, "computador desktop"],
  codigo: [Code2, "programar dev"], chip: [Cpu, "ia tecnologia"], banco: [Database, "dados"], nuvem: [Cloud, "online"],
  cadeado: [Lock, "seguro privado"], chave: [Key, "acesso senha"], escudo: [Shield, "protecao garantia"],
  engrenagem: [Settings, "configurar ajuste"], ferramenta: [Wrench, "consertar manutencao"], caixa: [Package, "produto pacote estoque"],
  caminhao: [Truck, "entrega frete"], presente: [Gift, "brinde oferta"], etiqueta: [Tag, "preco promocao"],
  porcento: [Percent, "desconto taxa"], brilho: [Sparkles, "novo magia ia"], paleta: [Palette, "cores design"],
  pincel: [Brush, "arte design"], livro: [BookOpen, "conteudo estudo"], formatura: [GraduationCap, "curso aula"],
  maleta: [Briefcase, "trabalho negocio b2b"], acordo: [Handshake, "parceria contrato fechar"], folha: [Leaf, "natural organico"],
  sol: [Sun, "dia claro"], lua: [Moon, "noite"], instagram: [Instagram, "insta social"], facebook: [Facebook, "meta social"],
  youtube: [Youtube, "video canal"], hashtag: [Hash, "tag social"], arroba: [AtSign, "perfil mencao"], sino: [Bell, "aviso notificacao"],
  marcador: [Bookmark, "salvar"], coroa: [Crown, "premium vip"], joia: [Gem, "valor premium"], medalha: [Award, "premio qualidade"],
  oculos: [Glasses, "otica visao"], medico: [Stethoscope, "saude clinica doutor"], pulso: [HeartPulse, "saude"],
  comida: [Utensils, "restaurante"], cafe: [Coffee, "pausa"], aviao: [Plane, "viagem"], carro: [Car, "veiculo"],
};

const semAcento = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function buscarIcones(termo) {
  const t = semAcento(termo.trim());
  const todos = Object.entries(ICONES);
  return (t ? todos.filter(([nome, [, tags]]) => nome.includes(t) || tags.includes(t)) : todos).map(([nome, [Comp]]) => ({ nome, Comp }));
}
export const iconeDe = (nome) => ICONES[nome]?.[0] ?? null;
