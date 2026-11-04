
import { create } from "zustand";

const useConversation = create((set) => ({
  selectedConversation: null,
  messages: [],
  conversations: [],
  searchResults: [], // Add searchResults to state
  setMessages: (messages) => set({ messages }),
  setSelectedConversation: (conversation) => set({ selectedConversation: conversation }),
  setSearchResults: (results) => set({ searchResults: results }), // Add setSearchResults action
  clearSearchResults: () => set({ searchResults: [] }) // Add clearSearchResults action
}));

export default useConversation;


