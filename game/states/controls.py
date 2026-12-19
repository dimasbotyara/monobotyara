"""Key binding screen: rebind any action by pressing a key."""

from __future__ import annotations

from typing import List, Optional

import pygame

from .. import audio, fonts, settings as st
from ..inputmap import ACTION_LABELS, ACTION_ORDER
from ..ui import Button, ScrollList, draw_text, panel
from .base import MenuState as MenuBase


class ControlsState(MenuBase):
    def on_enter(self) -> None:
        self.clear_widgets()
        self.list = ScrollList(pygame.Rect(60, 70, 320, 240), item_h=22)
        self.list.update_metrics(len(ACTION_ORDER))
        self.selected_action: Optional[str] = None
        self.waiting_t = 0.0
        self.msg = ""
        self.msg_t = 0.0
        self.add(Button((st.INTERNAL_W // 2 - 100, st.INTERNAL_H - 40, 200, 22),
                        "RESET TO DEFAULTS", on_click=self._reset))
        self.index = 0

    # -- actions -----------------------------------------------------------

    def _reset(self) -> None:
        self.app.input_map.reset()
        self.app.settings.keybinds = self.app.input_map.to_dict()
        self.app.settings.save()
        self._flash("DEFAULTS RESTORED")
        audio.play("confirm")

    def _flash(self, text: str) -> None:
        self.msg = text
        self.msg_t = 1.6

    # -- events ------------------------------------------------------------

    def handle_events(self, events: List[pygame.event.Event]) -> None:
        if self.selected_action is not None:
            # capture the next key press
            for ev in events:
                if ev.type == pygame.KEYDOWN:
                    if ev.key == pygame.K_ESCAPE:
                        self.selected_action = None
                        self._flash("CANCELLED")
                        audio.play("back")
                        return
                    action = self.selected_action
                    conflict = self.app.input_map.conflicting(action, ev.key)
                    self.app.input_map.rebind(action, ev.key)
                    self.app.settings.keybinds = self.app.input_map.to_dict()
                    self.app.settings.save()
                    self.selected_action = None
                    if conflict:
                        self._flash(f"'{self.app.input_map.label(ev.key)}' SWAPPED WITH "
                                    f"{ACTION_LABELS[conflict].upper()}")
                    else:
                        self._flash(f"{ACTION_LABELS[action].upper()} = "
                                    f"{self.app.input_map.label(ev.key)}")
                    audio.play("confirm")
                    return
            return

        # normal navigation: custom since rows are the list items
        for ev in events:
            if ev.type == pygame.KEYDOWN:
                if ev.key in (pygame.K_UP, pygame.K_w):
                    self.index = max(0, self.index - 1)
                    self.list.ensure_visible(self.index, len(ACTION_ORDER))
                    audio.play("select", volume_scale=0.4)
                elif ev.key in (pygame.K_DOWN, pygame.K_s):
                    self.index = min(len(ACTION_ORDER) - 1, self.index + 1)
                    self.list.ensure_visible(self.index, len(ACTION_ORDER))
                    audio.play("select", volume_scale=0.4)
                elif ev.key in (pygame.K_RETURN, pygame.K_KP_ENTER, pygame.K_SPACE,
                                pygame.K_LEFT, pygame.K_RIGHT, pygame.K_a, pygame.K_d):
                    action = ACTION_ORDER[self.index]
                    self.selected_action = action
                    audio.play("confirm")
                    return
                elif ev.key == pygame.K_ESCAPE:
                    self.on_back()
                elif ev.key == pygame.K_r:
                    self._reset()
            elif ev.type == pygame.MOUSEWHEEL:
                self.list.scroll_by(-ev.y * 22)
            elif ev.type == pygame.MOUSEMOTION:
                pos = self._to_internal(ev.pos)
                row = self._row_at(pos)
                if row is not None and row != self.index:
                    self.index = row
                    self.list.ensure_visible(self.index, len(ACTION_ORDER))
            elif ev.type == pygame.MOUSEBUTTONDOWN and ev.button == 1:
                pos = self._to_internal(ev.pos)
                # reset button
                for w in self.widgets:
                    if w.rect.collidepoint(pos):
                        w.handle(ev)
                        return
                row = self._row_at(pos)
                if row is not None:
                    self.index = row
                    self.selected_action = ACTION_ORDER[row]
                    audio.play("confirm")

    def _row_at(self, pos) -> Optional[int]:
        r = self.list.rect
        if not r.collidepoint(pos):
            return None
        rel = pos[1] - r.y + self.list.scroll
        idx = int(rel // self.list.item_h)
        if 0 <= idx < len(ACTION_ORDER):
            return idx
        return None

    def on_back(self) -> None:
        self.app.pop()

    def update(self, dt: float) -> None:
        self.waiting_t += dt
        if self.msg_t > 0:
            self.msg_t -= dt

    # -- draw --------------------------------------------------------------

    def draw(self, surf: pygame.Surface) -> None:
        surf.fill(st.BLACK)
        draw_text(surf, "KEY BINDINGS", 24, 18, 16, st.WHITE)
        pygame.draw.line(surf, st.WHITE, (24, 46), (st.INTERNAL_W - 24, 46))

        r = self.list.rect
        panel(surf, r.inflate(8, 8))
        self.list.draw(surf, len(ACTION_ORDER))

        y = r.y - self.list.scroll
        for i, action in enumerate(ACTION_ORDER):
            row = pygame.Rect(r.x, y, r.w, self.list.item_h - 2)
            y += self.list.item_h
            if row.bottom < r.y or row.top > r.bottom:
                continue
            sel = i == self.index
            if sel:
                pygame.draw.rect(surf, st.WHITE, row)
            color = st.BLACK if sel else st.WHITE
            draw_text(surf, ACTION_LABELS[action], row.x + 8, row.y + 5, 9, color)
            key = self.app.input_map.key_for(action)
            label = self.app.input_map.label(key)
            if sel and self.selected_action == action:
                label = "..." if int(self.waiting_t * 4) % 2 == 0 else "PRESS KEY"
            draw_text(surf, f"[ {label} ]", row.right - 90, row.y + 5, 9, color)

        # clip visual edges
        pygame.draw.rect(surf, st.BLACK, pygame.Rect(r.x - 2, r.y - 4, r.w + 4, 4))
        pygame.draw.rect(surf, st.BLACK, pygame.Rect(r.x - 2, r.bottom, r.w + 4, 6))

        if self.selected_action is not None:
            # modal prompt
            box = pygame.Rect(st.INTERNAL_W // 2 - 130, st.INTERNAL_H // 2 - 30, 260, 60)
            pygame.draw.rect(surf, st.WHITE, box)
            pygame.draw.rect(surf, st.BLACK, box.inflate(-4, -4), 1)
            draw_text(surf, "PRESS A KEY...", box.centerx, box.y + 14, 12, st.BLACK, "center")
            draw_text(surf, "ESC to cancel", box.centerx, box.y + 38, 8, (60, 60, 60), "center")

        if self.msg_t > 0:
            a = 255 if self.msg_t > 0.3 else int(255 * self.msg_t / 0.3)
            c = (a, a, a)
            draw_text(surf, self.msg, st.INTERNAL_W // 2, st.INTERNAL_H - 66, 9, c, "center")

        draw_text(surf, "ENTER / CLICK = REBIND   R = RESET   ESC = BACK",
                  st.INTERNAL_W // 2, st.INTERNAL_H - 14, 7, (90, 90, 90), "center")

        # draw the single reset button (never "selected" — rows own the index)
        m = self._to_internal(pygame.mouse.get_pos())
        for w in self.widgets:
            w.draw(surf, w.rect.collidepoint(m), False)
