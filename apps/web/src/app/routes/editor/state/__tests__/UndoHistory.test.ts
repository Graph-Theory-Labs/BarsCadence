import { createStore, StateCreator, StoreApi } from 'zustand';
import { temporal, TemporalState } from 'zundo';
import { throttledHistory } from '../UndoHistory';

interface Counter {
    count : number;
    add : () => void;
    put : (count : number) => void;
}

// Tests are compiled without the app's module resolution, which loses zundo's typing of the store it adds the
// history to; the store is typed by hand here instead.
type CounterStore = StoreApi<Counter> & { temporal : StoreApi<TemporalState<Counter>> };

// a store with the editor's history, its one part a count that each change adds one to
const counterStore = () => createStore<Counter>()(temporal<Counter>((set) => ({
    count: 0,
    add: () => set((state) => ({ count: state.count + 1 })),
    put: (count : number) => set({ count }),
}), { limit: 50, ...throttledHistory<Counter>(500) }) as unknown as StateCreator<Counter>) as unknown as CounterStore;

describe('throttledHistory', () => {
    beforeEach(() => {
        jest.useFakeTimers();
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    it('records the first change in a while at once', () => {
        const store = counterStore();
        store.getState().add();
        expect(store.temporal.getState().pastStates.map((state) => state.count)).toEqual([0]);
        store.temporal.getState().undo();
        expect(store.getState().count).toBe(0);
    });

    it('undoes only the last of two quick changes, as a New take a moment after an edit', () => {
        const store = counterStore();
        store.getState().add();
        jest.advanceTimersByTime(106);
        store.getState().add();
        jest.advanceTimersByTime(115);
        store.temporal.getState().undo();
        expect(store.getState().count).toBe(1);

        // and nothing recorded late lands on top of the undo
        jest.advanceTimersByTime(1000);
        expect(store.getState().count).toBe(1);
        expect(store.temporal.getState().futureStates.map((state) => state.count)).toEqual([2]);
        store.temporal.getState().undo();
        expect(store.getState().count).toBe(0);
        store.temporal.getState().redo();
        store.temporal.getState().redo();
        expect(store.getState().count).toBe(2);
    });

    it('leaves nothing to redo after a change made since the undo, however soon after it', () => {
        const store = counterStore();
        store.getState().put(1);
        jest.advanceTimersByTime(100);
        store.getState().put(2);
        jest.advanceTimersByTime(100);
        store.temporal.getState().undo();
        expect(store.getState().count).toBe(1);
        jest.advanceTimersByTime(50);
        store.getState().put(5);
        jest.advanceTimersByTime(50);
        store.temporal.getState().redo();
        expect(store.getState().count).toBe(5);
        expect(store.temporal.getState().futureStates).toEqual([]);
    });

    it('still records changes made close together as one step at most every interval', () => {
        const store = counterStore();
        for (let i = 0; i < 5; i++) {
            store.getState().add();
            jest.advanceTimersByTime(50);
        }
        jest.advanceTimersByTime(1000);
        // the state before the first, at once, and before the last, at the end of the interval
        expect(store.temporal.getState().pastStates.map((state) => state.count)).toEqual([0, 4]);
    });
});
