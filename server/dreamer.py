# DreamerVision architecture from training cell 18 of the project notebook.
import torch
from torch import nn
import torch.nn.functional as F


class SparseExpertAttention(nn.Module):
    def __init__(self, dim, num_experts=4, top_k=2, dropout=0.1):
        super().__init__()
        self.top_k = top_k
        self.router = nn.Linear(dim, num_experts)
        self.experts = nn.ModuleList([
            nn.Sequential(
                nn.Linear(dim, dim * 2),
                nn.GELU(),
                nn.Dropout(dropout),
                nn.Linear(dim * 2, dim),
                nn.Dropout(dropout)
            ) for _ in range(num_experts)
        ])

    def forward(self, x):
        orig_shape = x.shape
        x = x.view(-1, x.shape[-1])
        logits = self.router(x)
        weights, indices = torch.topk(logits, self.top_k, dim=-1)
        weights = F.softmax(weights, dim=-1)
        output = torch.zeros_like(x)
        for i, expert in enumerate(self.experts):
            mask = (indices == i).any(dim=-1)
            if mask.any():
                expert_out = expert(x[mask])
                for k in range(self.top_k):
                    k_mask = (indices[mask, k] == i)
                    if k_mask.any():
                        output[mask.nonzero(as_tuple=True)[0][k_mask]] += \
                            weights[mask][k_mask, k].unsqueeze(-1) * expert_out[k_mask]
        return output.view(*orig_shape)

class DreamerLayer(nn.Module):
    def __init__(self, dim, heads, dropout=0.1):
        super().__init__()
        self.sa = nn.MultiheadAttention(dim, heads, batch_first=True, dropout=dropout)
        self.da = nn.MultiheadAttention(dim, 1, batch_first=True, dropout=dropout)
        self.ea = SparseExpertAttention(dim, dropout=dropout)
        self.norm1 = nn.LayerNorm(dim)
        self.norm2 = nn.LayerNorm(dim)
        self.norm3 = nn.LayerNorm(dim)
        self.dropout = nn.Dropout(dropout)

    def forward(self, x, hidden_states):
        sa_out = self.sa(self.norm1(x), self.norm1(x), self.norm1(x))[0]
        x = x + self.dropout(sa_out)
        if hidden_states:
            past_hs = torch.cat(hidden_states, dim=1)
            da_out = self.da(self.norm2(x), past_hs, past_hs)[0]
            x = x + self.dropout(da_out)
        ea_out = self.ea(self.norm3(x))
        x = x + self.dropout(ea_out)
        return x

class DreamerVision(nn.Module):
    def __init__(self, image_size=224, patch_size=16, dim=512, heads=8, num_classes=4, max_depth=8, dropout=0.1):
        super().__init__()
        self.patch_embed = nn.Conv2d(3, dim, kernel_size=patch_size, stride=patch_size)
        self.cls_token = nn.Parameter(torch.randn(1, 1, dim))
        num_patches = (image_size // patch_size) ** 2
        self.pos_embed = nn.Parameter(torch.randn(1, num_patches + 1, dim))
        self.depth_embed = nn.Parameter(torch.randn(max_depth, 1, 1, dim))
        self.layer = DreamerLayer(dim, heads, dropout=dropout)
        self.norm = nn.LayerNorm(dim)
        self.head = nn.Linear(dim, num_classes)
        self.max_depth = max_depth

    def forward(self, x):
        b = x.shape[0]
        x = self.patch_embed(x).flatten(2).transpose(1, 2)
        x = torch.cat((self.cls_token.expand(b, -1, -1), x), dim=1)
        x = x + self.pos_embed
        hidden_states = []
        for d in range(self.max_depth):
            x_input = x + self.depth_embed[d]
            x = self.layer(x_input, hidden_states)
            hidden_states.append(self.norm(x))
        x = self.norm(x)
        return self.head(x[:, 0])

