import * as SecureStore from "expo-secure-store";
import { loadDeviceFamily, rememberDeviceFamily, storeDeviceFamily } from "@mobile/familyDevice";
import { api } from "@mobile/shared";

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (k: string) => store.get(k) ?? null);
  (SecureStore.setItemAsync as jest.Mock).mockImplementation(async (k: string, v: string) => { store.set(k, v); });
  (SecureStore.deleteItemAsync as jest.Mock).mockImplementation(async (k: string) => { store.delete(k); });
});

test("RT-02: a child created after the parent signed in reaches the picker's remembered family", async () => {
  const list = jest.spyOn(api, "listLearnersForParent").mockResolvedValueOnce({ status: "success", data: [] } as never);
  await rememberDeviceFamily("parent-1");
  expect((await loadDeviceFamily())?.learners).toEqual([]);
  list.mockResolvedValueOnce({ status: "success", data: [{ id: "l-2", firstName: "Sam" }] } as never);
  await rememberDeviceFamily("parent-1");
  expect((await loadDeviceFamily())?.learners).toEqual([{ id: "l-2", firstName: "Sam" }]);
  list.mockRestore();
});

test("RT-02: a roster the parent home already read refreshes the family without a second fetch", async () => {
  const list = jest.spyOn(api, "listLearnersForParent");
  await storeDeviceFamily("parent-1", [{ id: "l-1", firstName: "Maya" }, { id: "l-2", firstName: "Sam" }]);
  expect(list).not.toHaveBeenCalled();
  expect(await loadDeviceFamily()).toEqual({ parentId: "parent-1", learners: [{ id: "l-1", firstName: "Maya" }, { id: "l-2", firstName: "Sam" }] });
  list.mockRestore();
});
