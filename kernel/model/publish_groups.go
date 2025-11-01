// SiYuan - Refactor your thinking
// Copyright (c) 2020-present, b3log.org
//
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// This program is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU Affero General Public License for more details.
//
// You should have received a copy of the GNU Affero General Public License
// along with this program.  If not, see <https://www.gnu.org/licenses/>.

package model

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sync"
	"time"

	"github.com/88250/gulu"
	"github.com/siyuan-note/logging"
	"github.com/siyuan-note/siyuan/kernel/util"
)

// PublishGroup 发布访问分组
type PublishGroup struct {
	Name        string `json:"name"`        // 组名（唯一标识，不可为空）
	Description string `json:"description"` // 组描述
	CreatedAt   int64  `json:"createdAt"`   // 创建时间（毫秒时间戳）
}

var (
	publishGroupsLastModified int64
	publishGroups             []*PublishGroup
	publishGroupsLock         = sync.Mutex{}
)

// GetPublishGroups 获取所有分组（带缓存）
func GetPublishGroups() (ret []*PublishGroup) {
	ret = []*PublishGroup{}
	now := time.Now().UnixMilli()
	if now-publishGroupsLastModified < 30*1000 {
		return publishGroups
	}

	publishGroupsLock.Lock()
	defer publishGroupsLock.Unlock()

	publishGroupsLastModified = now

	publishGroupsPath := filepath.Join(util.DataDir, ".siyuan", "publishGroups.json")
	err := os.MkdirAll(filepath.Dir(publishGroupsPath), 0755)
	if err != nil {
		logging.LogErrorf("create dir for publishGroups.json failed: %s", err)
		return
	}

	if !gulu.File.IsExist(publishGroupsPath) {
		if err = gulu.File.WriteFileSafer(publishGroupsPath, []byte("[]"), 0644); err != nil {
			logging.LogErrorf("create publishGroups.json [%s] failed: %s", publishGroupsPath, err)
			return
		}
	}

	data, err := os.ReadFile(publishGroupsPath)
	if err != nil {
		logging.LogErrorf("read publishGroups.json [%s] failed: %s", publishGroupsPath, err)
		return
	}

	if err = gulu.JSON.UnmarshalJSON(data, &publishGroups); err != nil {
		logging.LogWarnf("unmarshal publishGroups.json failed: %s", err)
		return
	}

	ret = publishGroups
	return
}

// SetPublishGroup 创建或更新分组
func SetPublishGroup(group *PublishGroup) (err error) {
	now := time.Now().UnixMilli()
	publishGroupsLock.Lock()
	defer publishGroupsLock.Unlock()
	publishGroupsLastModified = now

	groups := GetPublishGroups()
	
	// 检查组名是否为空
	if group.Name == "" {
		err = errors.New("group name cannot be empty")
		return
	}

	// 查找是否存在同名分组
	foundIndex := -1
	for i, g := range groups {
		if g.Name == group.Name {
			foundIndex = i
			break
		}
	}

	if foundIndex != -1 {
		// 更新现有分组
		if group.CreatedAt == 0 {
			group.CreatedAt = groups[foundIndex].CreatedAt
		}
		groups[foundIndex] = group
	} else {
		// 创建新分组
		if group.CreatedAt == 0 {
			group.CreatedAt = now
		}
		groups = append(groups, group)
	}

	publishGroups = groups

	publishGroupsPath := filepath.Join(util.DataDir, ".siyuan", "publishGroups.json")
	err = os.MkdirAll(filepath.Dir(publishGroupsPath), 0755)
	if err != nil {
		msg := fmt.Sprintf("create dir for publishGroups.json [%s] failed: %s", publishGroupsPath, err)
		logging.LogErrorf(msg)
		err = errors.New(msg)
		return
	}

	data, err := gulu.JSON.MarshalJSON(groups)
	if err != nil {
		logging.LogErrorf("marshal publishGroups.json [%s] failed: %s", publishGroupsPath, err)
		return
	}

	err = gulu.File.WriteFileSafer(publishGroupsPath, data, 0644)
	if err != nil {
		msg := fmt.Sprintf("write publishGroups.json [%s] failed: %s", publishGroupsPath, err)
		logging.LogErrorf(msg)
		err = errors.New(msg)
		return
	}

	return
}

// RemovePublishGroup 删除分组
func RemovePublishGroup(groupName string) (err error) {
	now := time.Now().UnixMilli()
	publishGroupsLock.Lock()
	defer publishGroupsLock.Unlock()
	publishGroupsLastModified = now

	groups := GetPublishGroups()
	newGroups := []*PublishGroup{}

	found := false
	for _, g := range groups {
		if g.Name != groupName {
			newGroups = append(newGroups, g)
		} else {
			found = true
		}
	}

	if !found {
		err = errors.New("group not found")
		return
	}

	publishGroups = newGroups

	publishGroupsPath := filepath.Join(util.DataDir, ".siyuan", "publishGroups.json")
	err = os.MkdirAll(filepath.Dir(publishGroupsPath), 0755)
	if err != nil {
		msg := fmt.Sprintf("create dir for publishGroups.json [%s] failed: %s", publishGroupsPath, err)
		logging.LogErrorf(msg)
		err = errors.New(msg)
		return
	}

	data, err := gulu.JSON.MarshalJSON(newGroups)
	if err != nil {
		logging.LogErrorf("marshal publishGroups.json [%s] failed: %s", publishGroupsPath, err)
		return
	}

	err = gulu.File.WriteFileSafer(publishGroupsPath, data, 0644)
	if err != nil {
		msg := fmt.Sprintf("write publishGroups.json [%s] failed: %s", publishGroupsPath, err)
		logging.LogErrorf(msg)
		err = errors.New(msg)
		return
	}

	return
}

